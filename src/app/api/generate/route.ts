import { NextResponse } from "next/server";
import { generateImage, type AspectRatio, type ProviderName } from "@/lib/image-provider";

const VALID_RATIOS: AspectRatio[] = ["1:1", "16:9", "9:16"];
const VALID_PROVIDERS: ProviderName[] = ["agnes", "pollinations"];

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      prompt?: string;
      aspectRatio?: string;
      provider?: string;
    };

    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json({ ok: false, error: "请输入生图提示词（Prompt）" }, { status: 400 });
    }
    if (prompt.length > 1000) {
      return NextResponse.json({ ok: false, error: "提示词长度不能超过 1000 字符" }, { status: 400 });
    }

    const aspectRatio = VALID_RATIOS.includes(body.aspectRatio as AspectRatio)
      ? (body.aspectRatio as AspectRatio)
      : "1:1";

    const provider = VALID_PROVIDERS.includes(body.provider as ProviderName)
      ? (body.provider as ProviderName)
      : undefined;

    const result = await generateImage({ prompt, aspectRatio, provider });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "生图服务异常";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
