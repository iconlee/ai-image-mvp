// Cloudflare Turnstile 服务端人机校验工具

export function isTurnstileConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
}

export interface TurnstileVerifyResult {
  ok: boolean;
  errorCodes: string[];
}

/**
 * 向 Cloudflare siteverify 接口验证前端提交的一次性 Turnstile Token
 */
export async function verifyTurnstileToken(
  token: string,
  remoteIp?: string | null
): Promise<TurnstileVerifyResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { ok: true, errorCodes: [] };
  }

  if (!token || !token.trim()) {
    return { ok: false, errorCodes: ["missing-input-response"] };
  }

  const formData = new URLSearchParams();
  formData.append("secret", secret);
  formData.append("response", token.trim());
  if (remoteIp) {
    formData.append("remoteip", remoteIp);
  }

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: formData.toString(),
  });

  if (!res.ok) {
    return { ok: false, errorCodes: [`http-${res.status}`] };
  }

  const data = (await res.json()) as {
    success?: boolean;
    "error-codes"?: string[];
  };

  return {
    ok: Boolean(data.success),
    errorCodes: data["error-codes"] || [],
  };
}
