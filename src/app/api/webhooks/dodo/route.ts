import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { normalizeDodoWebhook, verifyDodoSignature } from "@/lib/payment";
import { sendPaymentReceiptEmail } from "@/lib/email/resend";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  // 1. 严格校验 Standard Webhooks 签名，拦截伪造请求
  const valid = verifyDodoSignature(rawBody, {
    id: req.headers.get("webhook-id"),
    timestamp: req.headers.get("webhook-timestamp"),
    signature: req.headers.get("webhook-signature"),
  });

  if (!valid) {
    return NextResponse.json({ ok: false, code: "INVALID_SIGNATURE", error: "Dodo Webhook 签名校验失败" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "无效 JSON 负载" }, { status: 400 });
  }

  const evt = normalizeDodoWebhook(payload);
  if (!evt.shouldGrant) {
    return NextResponse.json({ ok: true, ignored: true, eventType: evt.eventType });
  }

  if (!evt.userId || !evt.externalOrderId) {
    return NextResponse.json(
      { ok: true, skipped: true, reason: "缺少 user_id 或 external_order_id", eventType: evt.eventType },
      { status: 200 }
    );
  }

  const admin = createAdminSupabase();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Supabase Admin 未配置" }, { status: 500 });
  }

  // 2. 调用数据库原子 RPC 实现订单幂等去重 + 自动加积分
  const { data, error } = await admin.rpc("grant_order_credits", {
    p_user_id: evt.userId,
    p_provider: "dodo",
    p_external_order_id: evt.externalOrderId,
    p_amount_cents: evt.amountCents,
    p_currency: evt.currency,
    p_credits_added: evt.creditsAdded,
    p_raw_payload: evt.rawPayload,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const row = Array.isArray(data) ? data[0] : data;
  const applied = Boolean(row?.applied);
  const newCredits = Number(row?.new_credits ?? 0);

  // 3. 仅首次入账成功时发送 Resend 充值确认邮件
  let emailResult: { sent: boolean; id?: string; reason?: string } = { sent: false, reason: "REPLAY_SKIPPED" };
  if (applied) {
    const { data: profile } = await admin.from("profiles").select("email").eq("id", evt.userId).maybeSingle();
    if (profile?.email) {
      emailResult = await sendPaymentReceiptEmail({
        to: profile.email,
        provider: "dodo",
        externalOrderId: evt.externalOrderId,
        creditsAdded: evt.creditsAdded,
        newCredits,
        amountCents: evt.amountCents,
        currency: evt.currency,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    provider: "dodo",
    eventType: evt.eventType,
    externalOrderId: evt.externalOrderId,
    applied,
    newCredits,
    emailSent: emailResult.sent,
    emailReason: emailResult.reason,
  });
}
