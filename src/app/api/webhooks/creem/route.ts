import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { normalizeCreemWebhook, verifyCreemSignature } from "@/lib/payment";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("creem-signature");

  // 1. 严格校验 HMAC-SHA256 签名，拦截伪造请求
  if (!verifyCreemSignature(rawBody, signature)) {
    return NextResponse.json({ ok: false, code: "INVALID_SIGNATURE", error: "Creem Webhook 签名校验失败" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "无效 JSON 负载" }, { status: 400 });
  }

  const evt = normalizeCreemWebhook(payload);
  if (!evt.shouldGrant) {
    return NextResponse.json({ ok: true, ignored: true, eventType: evt.eventType });
  }

  if (!evt.userId || !evt.externalOrderId) {
    return NextResponse.json(
      { ok: true, skipped: true, reason: "缺少 user_id 或 external_order_id（可能为后台测试事件）", eventType: evt.eventType },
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
    p_provider: "creem",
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
  return NextResponse.json({
    ok: true,
    provider: "creem",
    eventType: evt.eventType,
    externalOrderId: evt.externalOrderId,
    applied: Boolean(row?.applied),
    newCredits: Number(row?.new_credits ?? 0),
  });
}
