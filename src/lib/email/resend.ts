/**
 * Resend 事务邮件模块（支付成功后自动发送充值确认收据）
 * 未配置 RESEND_API_KEY 时优雅降级为跳过，不阻断 Webhook 主流程。
 */
export async function sendPaymentReceiptEmail(params: {
  to: string;
  provider: "creem" | "dodo";
  externalOrderId: string;
  creditsAdded: number;
  newCredits: number;
  amountCents: number;
  currency: string;
}): Promise<{ sent: boolean; id?: string; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, reason: "RESEND_API_KEY_NOT_CONFIGURED" };
  }
  if (!params.to) {
    return { sent: false, reason: "MISSING_RECIPIENT" };
  }

  const from = process.env.RESEND_FROM_EMAIL?.trim() || "AI Image MVP <onboarding@resend.dev>";
  const amountFormatted = `${(params.amountCents / 100).toFixed(2)} ${params.currency}`;
  const providerLabel = params.provider === "creem" ? "Creem" : "Dodo Payments";

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #111827;">
      <h2 style="margin: 0 0 12px;">充值成功 / Payment Confirmed</h2>
      <p style="font-size: 14px; color: #374151; line-height: 1.6;">
        感谢使用 <strong>AI Image MVP</strong>！您的积分已自动到账。
      </p>
      <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 16px; margin: 16px 0; font-size: 13px; line-height: 1.8;">
        <div><strong>支付通道：</strong>${providerLabel}</div>
        <div><strong>订单编号：</strong><code>${params.externalOrderId}</code></div>
        <div><strong>支付金额：</strong>${amountFormatted}</div>
        <div><strong>到账积分：</strong>+${params.creditsAdded} Credits</div>
        <div><strong>当前余额：</strong>${params.newCredits} Credits</div>
      </div>
      <p style="font-size: 12px; color: #6b7280;">
        如有任何疑问或退款需求，请直接回复或联系：iconlee28@gmail.com
      </p>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: `[AI Image MVP] 充值成功 +${params.creditsAdded} 积分（订单 ${params.externalOrderId}）`,
        html,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { sent: false, reason: `HTTP_${res.status}: ${data?.message || "send failed"}` };
    }
    return { sent: true, id: data?.id };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : "network error" };
  }
}
