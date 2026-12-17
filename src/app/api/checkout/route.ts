import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createCheckoutSession, type PaymentProviderName } from "@/lib/payment";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Supabase 尚未配置" }, { status: 500 });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !user.email) {
      return NextResponse.json({ ok: false, error: "请先登录后再充值积分" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const provider: PaymentProviderName = body?.provider === "dodo" ? "dodo" : "creem";
    const packId = typeof body?.packId === "string" ? body.packId : "pack_50";
    const origin = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;

    const session = await createCheckoutSession({
      provider,
      packId,
      userId: user.id,
      userEmail: user.email,
      origin: origin.replace(/\/$/, ""),
    });

    return NextResponse.json({
      ok: true,
      provider,
      packId,
      checkoutUrl: session.checkoutUrl,
      sessionId: session.sessionId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "创建支付会话失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
