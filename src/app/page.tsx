"use client";

import { useState } from "react";

type AspectRatio = "1:1" | "16:9" | "9:16";
type ProviderName = "agnes" | "pollinations";

interface GenerateResponse {
  ok: boolean;
  imageUrl?: string;
  providerUsed?: string;
  model?: string;
  elapsedMs?: number;
  error?: string;
}

export default function HomePage() {
  const [prompt, setPrompt] = useState("A minimal isometric desk with a laptop, warm sunlight, studio render");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [provider, setProvider] = useState<ProviderName>("agnes");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<GenerateResponse | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, aspectRatio, provider }),
      });
      const data = (await res.json()) as GenerateResponse;
      if (!res.ok || !data.ok) {
        setError(data.error || "生成失败，请检查配置");
      } else {
        setResult(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "网络请求失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-10">
      <header className="mb-8 flex items-center justify-between border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">AI Image MVP</h1>
          <p className="text-xs text-gray-500 mt-1">
            目标域名：imgtest.8i8i.top · 当前阶段：Phase 1 本地生图闭环
          </p>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          Phase 1 Ready
        </span>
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

        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="w-full py-2.5 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
        >
          {loading ? "正在生成图片，请稍候..." : "生成图片"}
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
              download={`ai-image-${Date.now()}.png`}
              className="text-xs px-3 py-1.5 rounded-lg bg-gray-900 text-white hover:bg-gray-800"
            >
              下载图片
            </a>
          </div>
          <div className="rounded-lg overflow-hidden border border-gray-100 bg-gray-50 flex justify-center">
            <img
              src={result.imageUrl}
              alt={prompt}
              className="max-h-[540px] object-contain"
            />
          </div>
        </section>
      )}
    </main>
  );
}
