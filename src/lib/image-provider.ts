// 统一 AI 生图 Provider 抽象，支持 Agnes AI (OpenAI 兼容) 与 Pollinations 免费兜底

export type AspectRatio = "1:1" | "16:9" | "9:16";
export type ProviderName = "agnes" | "pollinations";

export interface GenerateImageInput {
  prompt: string;
  aspectRatio: AspectRatio;
  provider?: ProviderName;
}

export interface GenerateImageResult {
  imageUrl: string;
  providerUsed: ProviderName;
  model: string;
  elapsedMs: number;
}

const SIZE_MAP: Record<AspectRatio, { size: string; width: number; height: number }> = {
  "1:1": { size: "1024x1024", width: 1024, height: 1024 },
  "16:9": { size: "1344x768", width: 1344, height: 768 },
  "9:16": { size: "768x1344", width: 768, height: 1344 },
};

/**
 * 调用 Agnes AI（标准 OpenAI 兼容 /images/generations 协议）
 */
async function generateWithAgnes(input: GenerateImageInput): Promise<GenerateImageResult> {
  const apiKey = process.env.AGNES_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "未配置 AGNES_API_KEY：请在 D:\\dev\\ai-image-mvp\\.env.local 中填入 Agnes AI 的 API Key，或先切换到 Pollinations 免费通道测试闭环。"
    );
  }

  const baseUrl = (process.env.AGNES_BASE_URL || "https://apihub.agnes-ai.com/v1").replace(/\/+$/, "");
  const model = process.env.AGNES_MODEL || "agnes-image-2.1-flash";
  const { size } = SIZE_MAP[input.aspectRatio] || SIZE_MAP["1:1"];
  const start = Date.now();

  const res = await fetch(`${baseUrl}/images/generations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      prompt: input.prompt,
      size,
      n: 1,
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Agnes AI 请求失败 (${res.status}): ${text.slice(0, 300)}`);
  }

  let json: { data?: Array<{ url?: string; b64_json?: string }> };
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Agnes AI 返回非 JSON 响应: ${text.slice(0, 200)}`);
  }

  const first = json.data?.[0];
  const imageUrl = first?.url
    ? first.url
    : first?.b64_json
      ? `data:image/png;base64,${first.b64_json}`
      : "";

  if (!imageUrl) {
    throw new Error(`Agnes AI 响应缺少图片数据: ${text.slice(0, 200)}`);
  }

  return {
    imageUrl,
    providerUsed: "agnes",
    model,
    elapsedMs: Date.now() - start,
  };
}

/**
 * 调用 Pollinations 免费生图接口（公网免 Key 兜底，适合快速验收前后端链路）
 */
async function generateWithPollinations(input: GenerateImageInput): Promise<GenerateImageResult> {
  const { width, height } = SIZE_MAP[input.aspectRatio] || SIZE_MAP["1:1"];
  const seed = Math.floor(Math.random() * 1_000_000);
  const start = Date.now();

  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(input.prompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true`;
  const res = await fetch(url, { method: "GET" });

  if (!res.ok) {
    throw new Error(`Pollinations 生图失败 (${res.status})`);
  }

  const contentType = res.headers.get("content-type") || "image/jpeg";
  const buf = Buffer.from(await res.arrayBuffer());
  const imageUrl = `data:${contentType};base64,${buf.toString("base64")}`;

  return {
    imageUrl,
    providerUsed: "pollinations",
    model: "pollinations-free",
    elapsedMs: Date.now() - start,
  };
}

/**
 * 统一生图入口
 */
export async function generateImage(input: GenerateImageInput): Promise<GenerateImageResult> {
  const defaultProvider = (process.env.IMAGE_PROVIDER || "agnes") as ProviderName;
  const chosen = input.provider || defaultProvider;

  if (chosen === "pollinations") {
    return generateWithPollinations(input);
  }
  return generateWithAgnes(input);
}
