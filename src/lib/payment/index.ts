import crypto from "node:crypto";

export type PaymentProviderName = "creem" | "dodo";
export type PaymentMode = "test" | "live";

/**
 * 读取服务端支付模式环境变量（默认 test 沙箱，切正式收款只需将 PAYMENT_MODE 设为 live）
 */
export function getPaymentMode(): PaymentMode {
  return process.env.PAYMENT_MODE?.trim().toLowerCase() === "live" ? "live" : "test";
}

export interface CreditPack {
  id: string;
  name: string;
  credits: number;
  amountCents: number;
  currency: string;
  description: string;
}

export const CREDIT_PACKS: Record<string, CreditPack> = {
  pack_50: {
    id: "pack_50",
    name: "50 Credits Pack",
    credits: 50,
    amountCents: 500,
    currency: "USD",
    description: "一次性购买 50 积分（约可生成 50 张 AI 高清图片），永不过期",
  },
};

export interface NormalizedPaymentEvent {
  provider: PaymentProviderName;
  eventType: string;
  shouldGrant: boolean;
  externalOrderId: string;
  userId: string;
  creditsAdded: number;
  amountCents: number;
  currency: string;
  rawPayload: Record<string, unknown>;
}

export function getPaymentProviderStatus() {
  return {
    creem: Boolean(process.env.CREEM_API_KEY && process.env.CREEM_PRODUCT_ID_50),
    dodo: Boolean(process.env.DODO_API_KEY && process.env.DODO_PRODUCT_ID_50),
  };
}

/**
 * 统一创建支付结账会话（支持 Creem / Dodo Payments 双通道热切换）
 */
export async function createCheckoutSession(params: {
  provider: PaymentProviderName;
  packId: string;
  userId: string;
  userEmail: string;
  origin: string;
}): Promise<{ checkoutUrl: string; sessionId: string }> {
  const pack = CREDIT_PACKS[params.packId];
  if (!pack) {
    throw new Error(`未知的积分套餐: ${params.packId}`);
  }

  const successUrl = `${params.origin}/?payment=success&provider=${params.provider}`;

  if (params.provider === "creem") {
    const apiKey = process.env.CREEM_API_KEY;
    const productId = process.env.CREEM_PRODUCT_ID_50;
    const defaultCreemBase = getPaymentMode() === "live" ? "https://api.creem.io" : "https://test-api.creem.io";
    const baseUrl = (process.env.CREEM_API_BASE_URL || defaultCreemBase).replace(/\/$/, "");
    if (!apiKey || !productId) {
      throw new Error("Creem 支付通道尚未配置 CREEM_API_KEY 或 CREEM_PRODUCT_ID_50");
    }

    const requestId = `creem_${params.userId}_${Date.now()}`;
    const res = await fetch(`${baseUrl}/v1/checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        product_id: productId,
        request_id: requestId,
        success_url: successUrl,
        customer: { email: params.userEmail },
        metadata: {
          user_id: params.userId,
          pack_id: pack.id,
          credits: String(pack.credits),
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.checkout_url) {
      throw new Error(`Creem 创建结账失败 (${res.status}): ${data?.message || data?.error || JSON.stringify(data).slice(0, 180)}`);
    }
    return { checkoutUrl: data.checkout_url, sessionId: data.id || requestId };
  }

  if (params.provider === "dodo") {
    const apiKey = process.env.DODO_API_KEY;
    const productId = process.env.DODO_PRODUCT_ID_50;
    const defaultDodoBase = getPaymentMode() === "live" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
    const baseUrl = (process.env.DODO_API_BASE_URL || defaultDodoBase).replace(/\/$/, "");
    if (!apiKey || !productId) {
      throw new Error("Dodo Payments 通道尚未配置 DODO_API_KEY 或 DODO_PRODUCT_ID_50");
    }

    const res = await fetch(`${baseUrl}/checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: { email: params.userEmail },
        return_url: successUrl,
        metadata: {
          user_id: params.userId,
          pack_id: pack.id,
          credits: String(pack.credits),
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.checkout_url) {
      throw new Error(`Dodo 创建结账失败 (${res.status}): ${data?.message || data?.error || JSON.stringify(data).slice(0, 180)}`);
    }
    return { checkoutUrl: data.checkout_url, sessionId: data.session_id || data.id || "" };
  }

  throw new Error(`不支持的支付通道: ${params.provider}`);
}

/**
 * 常数时间比较字符串，防止时序攻击
 */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * 校验 Creem Webhook 签名（Header: creem-signature, HMAC-SHA256 hex）
 */
export function verifyCreemSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.CREEM_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return safeEqual(expected, signatureHeader.trim().toLowerCase());
}

/**
 * 校验 Dodo Payments Webhook 签名（Standard Webhooks 规范：webhook-id / webhook-timestamp / webhook-signature）
 */
export function verifyDodoSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null }
): boolean {
  const secret = process.env.DODO_WEBHOOK_SECRET;
  if (!secret || !headers.id || !headers.timestamp || !headers.signature) return false;

  const keyBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signedContent = `${headers.id}.${headers.timestamp}.${rawBody}`;
  const expectedB64 = crypto.createHmac("sha256", keyBytes).update(signedContent, "utf8").digest("base64");

  const candidates = headers.signature
    .split(" ")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .map((part) => part.slice(3));

  return candidates.some((sig) => safeEqual(expectedB64, sig));
}

/**
 * 归一化 Creem Webhook 事件到统一内部结构
 */
export function normalizeCreemWebhook(payload: Record<string, unknown>): NormalizedPaymentEvent {
  const eventType = String(payload.eventType || payload.type || "");
  const obj = (payload.object || payload.data || {}) as Record<string, unknown>;
  const order = (obj.order || {}) as Record<string, unknown>;
  const metadata = ((obj.metadata || order.metadata || {}) as Record<string, unknown>);

  const shouldGrant = eventType === "checkout.completed" || eventType === "order.paid";
  const externalOrderId = String(order.id || obj.id || payload.id || "");
  let userId = String(metadata.user_id || "");

  // 若 metadata 未透传，尝试从 request_id（creem_<uuid>_<ts>）兜底提取
  if (!userId && typeof obj.request_id === "string") {
    const m = obj.request_id.match(/^creem_([0-9a-f-]{36})_/i);
    if (m) userId = m[1];
  }

  const packId = String(metadata.pack_id || "pack_50");
  const fallbackPack = CREDIT_PACKS[packId] || CREDIT_PACKS.pack_50;
  const creditsAdded = Number(metadata.credits || fallbackPack.credits) || fallbackPack.credits;
  const amountCents = Number(order.amount || obj.amount || fallbackPack.amountCents) || fallbackPack.amountCents;
  const currency = String(order.currency || obj.currency || fallbackPack.currency).toUpperCase();

  return {
    provider: "creem",
    eventType,
    shouldGrant,
    externalOrderId,
    userId,
    creditsAdded,
    amountCents,
    currency,
    rawPayload: payload,
  };
}

/**
 * 归一化 Dodo Payments Webhook 事件到统一内部结构
 */
export function normalizeDodoWebhook(payload: Record<string, unknown>): NormalizedPaymentEvent {
  const eventType = String(payload.type || payload.event_type || "");
  const data = (payload.data || payload) as Record<string, unknown>;
  const metadata = (data.metadata || {}) as Record<string, unknown>;

  const shouldGrant = eventType === "payment.succeeded";
  const externalOrderId = String(data.payment_id || data.id || payload.id || "");
  const userId = String(metadata.user_id || "");
  const packId = String(metadata.pack_id || "pack_50");
  const fallbackPack = CREDIT_PACKS[packId] || CREDIT_PACKS.pack_50;
  const creditsAdded = Number(metadata.credits || fallbackPack.credits) || fallbackPack.credits;
  const amountCents = Number(data.total_amount || data.amount || fallbackPack.amountCents) || fallbackPack.amountCents;
  const currency = String(data.currency || fallbackPack.currency).toUpperCase();

  return {
    provider: "dodo",
    eventType,
    shouldGrant,
    externalOrderId,
    userId,
    creditsAdded,
    amountCents,
    currency,
    rawPayload: payload,
  };
}
