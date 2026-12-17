import Link from "next/link";

export const metadata = {
  title: "Privacy Policy | AI Image MVP",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 px-4 py-12">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link href="/" className="text-sm text-indigo-400 hover:text-indigo-300">
          ← 返回首页 / Back to Home
        </Link>
        <h1 className="text-3xl font-bold text-white">Privacy Policy / 隐私政策</h1>
        <p className="text-sm text-slate-400">Last updated: December 17, 2026</p>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">1. Information We Collect</h2>
          <p>
            When you sign in via Google OAuth, GitHub OAuth, or email/password, we store your email address,
            account identifier, credit balance, and image generation prompts/history in Supabase PostgreSQL.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">2. Payment Processing (MoR)</h2>
          <p>
            All payments are processed securely by our Merchant of Record partners (Creem and Dodo Payments).
            We never collect, see, or store your credit card numbers or banking credentials.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">3. Security &amp; Anti-Abuse</h2>
          <p>
            We use Cloudflare Turnstile to protect our generation endpoints from automated bots and abuse.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">4. Contact &amp; Data Deletion</h2>
          <p>
            To request data export or account deletion, email us at{" "}
            <a href="mailto:iconlee28@gmail.com" className="text-indigo-400 underline">
              iconlee28@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
