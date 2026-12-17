"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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

interface OrderItem {
  id: string;
  provider: string;
  external_order_id: string;
  amount_cents: number;
  currency: string;
  credits_added: number;
  status: string;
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

  // 阶段 2/4：用户登录、积分、双支付通道与订单状态
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [paymentProviders, setPaymentProviders] = useState({ creem: false, dodo: false });
  const [paymentMode, setPaymentMode] = useState<"test" | "live">("test");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [generations, setGenerations] = useState<GenerationItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<"" | "creem" | "dodo">("");
  const [checkoutError, setCheckoutError] = useState("");
  const [paymentNotice, setPaymentNotice] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"" | "google" | "github">("");
  const [authMessage, setAuthMessage] = useState("");

  const fetchMe = useCallback(async () => {
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      const data = await res.json();
      if (data.ok) {
        setSupabaseConfigured(Boolean(data.supabaseConfigured));
        if (data.paymentProviders) {
          setPaymentProviders(data.paymentProviders);
        }
        if (data.paymentMode === "live" || data.paymentMode === "test") {
          setPaymentMode(data.paymentMode);
        }
        setUser(data.user || null);
        setGenerations(data.generations || []);
        setOrders(data.orders || []);
      }
    } catch {
      // 忽略初始化读取异常
    }
  }, []);

  useEffect(() => {
    fetchMe();
    // 识别支付回跳参数，自动展示到账提示并二次刷新余额
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("payment") === "success") {
        const prov = params.get("provider") || "payment";
        setPaymentNotice(`已从 ${prov.toUpperCase()} 支付页返回，Webhook 到账后积分会自动增加（如尚未刷新可稍候 2 秒）。`);
        const timer = setTimeout(() => fetchMe(), 2500);
        return () => clearTimeout(timer);
      }
    }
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

  async function handleOAuthSignIn(oauthProvider: "google" | "github") {
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setAuthMessage("尚未配置 Supabase 环境变量");
      return;
    }

    setOauthLoading(oauthProvider);
    setAuthMessage("");
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: oauthProvider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthErr) {
        setAuthMessage(oauthErr.message);
        setOauthLoading("");
      }
    } catch (err) {
      setAuthMessage(err instanceof Error ? err.message : "第三方登录发起失败");
      setOauthLoading("");
    }
  }

  async function handleCheckout(payProvider: "creem" | "dodo") {
    if (!user) {
      setShowPricingModal(false);
      setShowAuthModal(true);
      return;
    }
    setCheckoutLoading(payProvider);
    setCheckoutError("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: payProvider, packId: "pack_50" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.checkoutUrl) {
        setCheckoutError(data.error || "创建支付链接失败");
        setCheckoutLoading("");
        return;
      }
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "网络请求失败");
      setCheckoutLoading("");
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setGenerations([]);
    setOrders([]);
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
        } else if (data.code === "INSUFFICIENT_CREDITS") {
          setShowPricingModal(true);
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
            目标域名：imgtest.8i8i.top · {supabaseConfigured ? "全链路登录、防刷与双支付闭环" : "Phase 1 本地生图模式"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {supabaseConfigured ? (
            user ? (
              <>
                <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                  积分：{user.credits}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutError("");
                    setShowPricingModal(true);
                  }}
                  className="text-xs px-2.5 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 font-medium"
                >
                  充值积分 (+50)
                </button>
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

      {paymentNotice && (
        <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span>{paymentNotice}</span>
          <button
            type="button"
            onClick={() => {
              fetchMe();
              setPaymentNotice("");
            }}
            className="shrink-0 px-2 py-1 rounded border border-emerald-300 hover:bg-emerald-100"
          >
            刷新余额
          </button>
        </div>
      )}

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

      {supabaseConfigured && user && orders.length > 0 && (
        <section className="mt-8 bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-800 mb-2.5">我的充值订单（Webhook 幂等入库）</h2>
          <div className="space-y-2">
            {orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-gray-100 pt-2 first:border-t-0 first:pt-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium uppercase">
                    {o.provider}
                  </span>
                  <span className="text-gray-700 font-mono">{o.external_order_id}</span>
                </div>
                <div className="text-gray-600">
                  +{o.credits_added} 积分 · {(o.amount_cents / 100).toFixed(2)} {o.currency} · {o.status}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {showPricingModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900">充值积分</h2>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-medium border ${
                    paymentMode === "live"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {paymentMode === "live" ? "正式收款模式" : "沙箱测试模式 · 不扣真钱"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPricingModal(false)}
                className="text-gray-400 hover:text-gray-700 text-sm"
              >
                关闭
              </button>
            </div>
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-4 mb-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-gray-900">50 Credits Pack</span>
                <span className="text-xl font-bold text-indigo-700">$5.00</span>
              </div>
              <p className="text-xs text-gray-600 mt-1">
                一次性购买 50 积分（约可生成 50 张 AI 图片），支付回调 Webhook 验签通过后自动幂等入账并发送确认邮件。
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={Boolean(checkoutLoading) || !paymentProviders.creem}
                onClick={() => handleCheckout("creem")}
                className="w-full py-2.5 px-3 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
              >
                {checkoutLoading === "creem"
                  ? "正在创建 Creem 结账会话..."
                  : paymentProviders.creem
                    ? paymentMode === "live"
                      ? "使用 Creem 支付 ($5 / +50 积分)"
                      : "使用 Creem 沙箱支付 ($5 / +50 积分)"
                    : "Creem 通道未配置"}
              </button>

              <button
                type="button"
                disabled={Boolean(checkoutLoading) || !paymentProviders.dodo}
                onClick={() => handleCheckout("dodo")}
                className="w-full py-2.5 px-3 rounded-lg border border-gray-300 bg-white text-gray-800 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                {checkoutLoading === "dodo"
                  ? "正在创建 Dodo 结账会话..."
                  : paymentProviders.dodo
                    ? paymentMode === "live"
                      ? "使用 Dodo Payments 支付 ($5 / +50 积分)"
                      : "使用 Dodo Payments 沙箱支付 ($5 / +50 积分)"
                    : "Dodo Payments 通道待开启 2FA 密钥后自动启用"}
              </button>
            </div>

            {checkoutError && (
              <div className="mt-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {checkoutError}
              </div>
            )}
          </div>
        </div>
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

            <div className="space-y-2.5 mb-4">
              <button
                type="button"
                disabled={Boolean(oauthLoading) || authLoading}
                onClick={() => handleOAuthSignIn("google")}
                className="w-full py-2 px-3 rounded-lg border border-gray-300 bg-white text-gray-800 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.28a12 12 0 0 0 0 10.76l4-3.09z" />
                  <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09c.95-2.84 3.6-4.95 6.72-4.95z" />
                </svg>
                {oauthLoading === "google" ? "正在跳转 Google 授权..." : "使用 Google 账号继续"}
              </button>

              <button
                type="button"
                disabled={Boolean(oauthLoading) || authLoading}
                onClick={() => handleOAuthSignIn("github")}
                className="w-full py-2 px-3 rounded-lg border border-gray-900 bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.06 11.06 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.4-5.25 5.68.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
                </svg>
                {oauthLoading === "github" ? "正在跳转 GitHub 授权..." : "使用 GitHub 账号继续"}
              </button>
            </div>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-2 text-gray-400">或使用邮箱登录 / 注册</span>
              </div>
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
      <footer className="mt-12 pt-6 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
        <div>© {new Date().getFullYear()} AI Image MVP · Support: iconlee28@gmail.com</div>
        <nav className="flex items-center gap-4">
          <Link href="/privacy" className="hover:text-gray-900 underline">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-gray-900 underline">
            Terms of Service
          </Link>
          <Link href="/refund" className="hover:text-gray-900 underline">
            Refund Policy
          </Link>
        </nav>
      </footer>
    </main>
  );
}
