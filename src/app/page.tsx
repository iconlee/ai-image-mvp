"use client";

import { useCallback, useEffect, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { TurnstileWidget } from "@/components/TurnstileWidget";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";

type AspectRatio = "1:1" | "16:9" | "9:16";
type ProviderName = "agnes" | "pollinations";

interface UserProfile {
  id: string;
  email: string;
  credits: number;
}

interface GenerationItem {
  id: string;
  prompt: string;
  aspect_ratio: string;
  provider: string;
  model: string | null;
  image_url: string | null;
  status: string;
  cost_credits: number;
  error_message: string | null;
  elapsed_ms: number | null;
  created_at: string;
}

interface GenerateResponse {
  ok: boolean;
  code?: string;
  imageUrl?: string;
  providerUsed?: string;
  model?: string;
  elapsedMs?: number;
  remainingCredits?: number;
  error?: string;
}

export default function HomePage() {
  const [prompt, setPrompt] = useState("A minimal isometric desk with a laptop, warm sunlight, studio render");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [provider, setProvider] = useState<ProviderName>("agnes");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  // 阶段 2：用户登录与积分状态
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [generations, setGenerations] = useState<GenerationItem[]>([]);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  const fetchMe = useCallback(async () => {
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      const data = await res.json();
      if (data.ok) {
        setSupabaseConfigured(Boolean(data.supabaseConfigured));
        setUser(data.user || null);
        setGenerations(data.generations || []);
      }
    } catch {
      // 忽略初始化读取异常
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setAuthMessage("尚未配置 Supabase 环境变量");
      return;
    }

    setAuthLoading(true);
    setAuthMessage("");
    try {
      if (authMode === "signup") {
        const { error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpErr) {
          setAuthMessage(signUpErr.message);
        } else {
          setAuthMessage("注册成功！如未自动登录，请检查邮箱确认链接或直接切换登录。");
          await fetchMe();
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) {
          setAuthMessage(signInErr.message);
        } else {
          setShowAuthModal(false);
          setEmail("");
          setPassword("");
          await fetchMe();
        }
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setGenerations([]);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError("请先等待上方人机校验（Turnstile）通过后再生成图片。");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, aspectRatio, provider, turnstileToken }),
      });
      const data = (await res.json()) as GenerateResponse;

      if (typeof data.remainingCredits === "number" && user) {
        setUser({ ...user, credits: data.remainingCredits });
      }

      if (!res.ok || !data.ok) {
        setError(data.error || "生成失败，请检查配置");
        if (data.code === "UNAUTHORIZED") {
          setShowAuthModal(true);
        }
      } else {
        setResult(data);
        if (supabaseConfigured) {
          await fetchMe();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "网络请求失败");
    } finally {
      setLoading(false);
      if (TURNSTILE_SITE_KEY) {
        setTurnstileResetSignal((n) => n + 1);
      }
    }
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">AI Image MVP</h1>
          <p className="text-xs text-gray-500 mt-1">
            目标域名：imgtest.8i8i.top · {supabaseConfigured ? "Phase 2 登录与积分闭环" : "Phase 1 本地生图模式"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {supabaseConfigured ? (
            user ? (
              <>
                <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                  积分：{user.credits}
                </span>
                <span className="text-xs text-gray-600 max-w-[160px] truncate">{user.email}</span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs px-2.5 py-1 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                >
                  退出
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthMessage("");
                  setShowAuthModal(true);
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-900 text-white hover:bg-gray-800"
              >
                登录 / 注册（送 3 积分）
              </button>
            )
          ) : (
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Agnes AI Ready
            </span>
          )}
        </div>
      </header>

      <form onSubmit={handleGenerate} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            生图提示词（Prompt）
          </label>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="输入英文或中文画面描述..."
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              画幅比例
            </label>
            <div className="flex gap-2">
              {(["1:1", "16:9", "9:16"] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`flex-1 py-1.5 text-sm rounded-lg border ${
                    aspectRatio === ratio
                      ? "bg-gray-900 text-white border-gray-900"
                      : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              生图通道（Provider）
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setProvider("agnes")}
                className={`flex-1 py-1.5 text-sm rounded-lg border ${
                  provider === "agnes"
                    ? "bg-gray-900 text-white border-gray-900"
                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                }`}
              >
                Agnes AI
              </button>
              <button
                type="button"
                onClick={() => setProvider("pollinations")}
                className={`flex-1 py-1.5 text-sm rounded-lg border ${
                  provider === "pollinations"
                    ? "bg-gray-900 text-white border-gray-900"
                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                }`}
              >
                Pollinations (免Key)
              </button>
            </div>
          </div>
        </div>

        {TURNSTILE_SITE_KEY && (
          <TurnstileWidget
            siteKey={TURNSTILE_SITE_KEY}
            resetSignal={turnstileResetSignal}
            onToken={setTurnstileToken}
          />
        )}

        <button
          type="submit"
          disabled={loading || !prompt.trim() || (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken)}
          className="w-full py-2.5 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
        >
          {loading ? "正在生成图片，请稍候..." : supabaseConfigured ? "生成图片（消耗 1 积分）" : "生成图片"}
        </button>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 whitespace-pre-wrap">
            {error}
          </div>
        )}
      </form>

      {result?.imageUrl && (
        <section className="mt-6 bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs text-gray-500">
              通道：<span className="font-medium text-gray-800">{result.providerUsed}</span> · 模型：
              <span className="font-medium text-gray-800">{result.model}</span> · 耗时：
              <span className="font-medium text-gray-800">{((result.elapsedMs || 0) / 1000).toFixed(2)}s</span>
            </div>
            <a
              href={result.imageUrl}
              target="_blank"
              rel="noreferrer"
              download={`ai-image-${Date.now()}.png`}
              className="text-xs px-3 py-1.5 rounded-lg bg-gray-900 text-white hover:bg-gray-800"
            >
              打开 / 下载原图
            </a>
          </div>
          <div className="rounded-lg overflow-hidden border border-gray-100 bg-gray-50 flex justify-center">
            <img src={result.imageUrl} alt={prompt} className="max-h-[540px] object-contain" />
          </div>
        </section>
      )}

      {supabaseConfigured && user && generations.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">我的生成历史（数据库持久化）</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {generations.map((g) => (
              <div key={g.id} className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm">
                {g.image_url ? (
                  <img
                    src={g.image_url}
                    alt={g.prompt}
                    className="w-full h-44 object-cover rounded-lg bg-gray-50 mb-2"
                  />
                ) : (
                  <div className="w-full h-44 rounded-lg bg-gray-100 flex items-center justify-center text-xs text-gray-400 mb-2">
                    {g.status === "failed" ? `生成失败（已退分）` : "生成中..."}
                  </div>
                )}
                <p className="text-xs text-gray-800 line-clamp-2">{g.prompt}</p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500">
                  <span>{g.provider} · {g.aspect_ratio}</span>
                  <span>{g.status}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-gray-900">
                {authMode === "login" ? "登录账号" : "注册新账号（免费送 3 积分）"}
              </h2>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="text-gray-400 hover:text-gray-700 text-sm"
              >
                关闭
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div>
                <label className="block text-xs text-gray-600 mb-1">邮箱</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">密码（至少 6 位）</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              {authMessage && (
                <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {authMessage}
                </div>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
              >
                {authLoading ? "提交中..." : authMode === "login" ? "登录" : "注册"}
              </button>
            </form>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === "login" ? "signup" : "login");
                  setAuthMessage("");
                }}
                className="text-xs text-gray-600 hover:text-gray-900 underline"
              >
                {authMode === "login" ? "没有账号？去注册" : "已有账号？去登录"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
