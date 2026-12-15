import { NextResponse } from "next/server";
import { generateImage, type AspectRatio, type ProviderName } from "@/lib/image-provider";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isTurnstileConfigured, verifyTurnstileToken } from "@/lib/turnstile";

const VALID_RATIOS: AspectRatio[] = ["1:1", "16:9", "9:16"];
const VALID_PROVIDERS: ProviderName[] = ["agnes", "pollinations"];
const COST_PER_GENERATION = 1;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      prompt?: string;
      aspectRatio?: string;
      provider?: string;
      turnstileToken?: string;
    };

    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json({ ok: false, error: "请输入生图提示词（Prompt）" }, { status: 400 });
    }
    if (prompt.length > 1000) {
      return NextResponse.json({ ok: false, error: "提示词长度不能超过 1000 字符" }, { status: 400 });
    }

    // 阶段 3：服务端强制校验 Cloudflare Turnstile 人机 Token（先验人机，防未授权脚本刷接口）
    if (isTurnstileConfigured()) {
      const forwardedFor = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for");
      const remoteIp = forwardedFor ? forwardedFor.split(",")[0].trim() : null;
      const check = await verifyTurnstileToken(body.turnstileToken || "", remoteIp);
      if (!check.ok) {
        return NextResponse.json(
          {
            ok: false,
            code: "TURNSTILE_FAILED",
            error: `人机校验未通过（${check.errorCodes.join(", ") || "invalid-token"}），请完成验证后重试。`,
          },
          { status: 403 }
        );
      }
    }

    const aspectRatio = VALID_RATIOS.includes(body.aspectRatio as AspectRatio)
      ? (body.aspectRatio as AspectRatio)
      : "1:1";

    const provider = VALID_PROVIDERS.includes(body.provider as ProviderName)
      ? (body.provider as ProviderName)
      : undefined;

    const supabase = await createServerSupabase();
    const admin = createAdminSupabase();

    // 阶段 2 模式：已配置 Supabase 时强制登录 + 原子扣积分 + 落库 + 失败自动退分
    if (supabase && admin) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        return NextResponse.json(
          { ok: false, code: "UNAUTHORIZED", error: "请先登录账号再生成图片（新用户免费送 3 积分）" },
          { status: 401 }
        );
      }

      // 兜底确保 profiles 行存在
      await admin
        .from("profiles")
        .upsert({ id: user.id, email: user.email }, { onConflict: "id", ignoreDuplicates: true });

      // 原子扣减 1 积分（数据库层防并发扣成负数）
      const { data: remainingAfterDeduct, error: deductErr } = await admin.rpc("deduct_credits", {
        p_user_id: user.id,
        p_amount: COST_PER_GENERATION,
      });

      if (deductErr) {
        return NextResponse.json(
          { ok: false, error: `积分扣减失败，请确认已执行 supabase/schema.sql: ${deductErr.message}` },
          { status: 500 }
        );
      }

      if (typeof remainingAfterDeduct === "number" && remainingAfterDeduct < 0) {
        return NextResponse.json(
          {
            ok: false,
            code: "INSUFFICIENT_CREDITS",
            error: "积分不足（当前剩余 0 积分），请充值后继续生成。",
            remainingCredits: 0,
          },
          { status: 402 }
        );
      }

      // 写入 pending 生图记录
      const { data: genRow } = await admin
        .from("generations")
        .insert({
          user_id: user.id,
          prompt,
          aspect_ratio: aspectRatio,
          provider: provider || process.env.IMAGE_PROVIDER || "agnes",
          status: "pending",
          cost_credits: COST_PER_GENERATION,
        })
        .select("id")
        .single();

      try {
        const result = await generateImage({ prompt, aspectRatio, provider });

        if (genRow?.id) {
          await admin
            .from("generations")
            .update({
              provider: result.providerUsed,
              model: result.model,
              image_url: result.imageUrl,
              status: "succeeded",
              elapsed_ms: result.elapsedMs,
            })
            .eq("id", genRow.id);
        }

        return NextResponse.json({
          ok: true,
          ...result,
          generationId: genRow?.id || null,
          remainingCredits: remainingAfterDeduct,
        });
      } catch (genErr) {
        // 生图失败自动原子退回 1 积分
        const { data: refundedCredits } = await admin.rpc("refund_credits", {
          p_user_id: user.id,
          p_amount: COST_PER_GENERATION,
        });

        const message = genErr instanceof Error ? genErr.message : "生图服务异常";
        if (genRow?.id) {
          await admin
            .from("generations")
            .update({
              status: "failed",
              error_message: message.slice(0, 500),
            })
            .eq("id", genRow.id);
        }

        return NextResponse.json(
          {
            ok: false,
            error: `${message}（已自动退回 ${COST_PER_GENERATION} 积分）`,
            remainingCredits: refundedCredits,
          },
          { status: 500 }
        );
      }
    }

    // 阶段 1 本地裸测模式（未配置 Supabase 时直接出图）
    const result = await generateImage({ prompt, aspectRatio, provider });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "生图服务异常";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
