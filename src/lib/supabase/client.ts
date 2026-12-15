import { createBrowserClient } from "@supabase/ssr";

/**
 * 检查是否已配置 Supabase 公开环境变量
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  );
}

/**
 * 浏览器端 Supabase 客户端（用于登录、退出与读取当前会话）
 */
export function createBrowserSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  if (!url || !key) {
    return null;
  }
  return createBrowserClient(url, key);
}
