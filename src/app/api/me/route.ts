import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();

  if (!supabase || !admin) {
    return NextResponse.json({
      ok: true,
      supabaseConfigured: false,
      user: null,
      generations: [],
    });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({
      ok: true,
      supabaseConfigured: true,
      user: null,
      generations: [],
    });
  }

  // 读取或兜底初始化用户积分资料
  let { data: profile } = await admin
    .from("profiles")
    .select("id, email, credits")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    const { data: inserted } = await admin
      .from("profiles")
      .insert({ id: user.id, email: user.email, credits: 3 })
      .select("id, email, credits")
      .single();
    profile = inserted;
  }

  const { data: generations } = await admin
    .from("generations")
    .select("id, prompt, aspect_ratio, provider, model, image_url, status, cost_credits, error_message, elapsed_ms, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(12);

  return NextResponse.json({
    ok: true,
    supabaseConfigured: true,
    user: {
      id: user.id,
      email: user.email || profile?.email || "",
      credits: profile?.credits ?? 0,
    },
    generations: generations || [],
  });
}
