import Link from "next/link";

export const metadata = {
  title: "Terms of Service | AI Image MVP",
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 px-4 py-12">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link href="/" className="text-sm text-indigo-400 hover:text-indigo-300">
          ← 返回首页 / Back to Home
        </Link>
        <h1 className="text-3xl font-bold text-white">Terms of Service / 服务条款</h1>
        <p className="text-sm text-slate-400">Last updated: December 17, 2026</p>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">1. Service &amp; Credits</h2>
          <p>
            AI Image MVP provides AI-powered text-to-image generation using a credit-based system.
            New accounts receive 3 complimentary starter credits. Additional one-time credit packs never expire.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">2. Acceptable Use</h2>
          <p>
            You agree not to generate illegal, abusive, infringing, or harmful content, and not to bypass
            rate limits or bot protection mechanisms.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">3. Billing &amp; Contact</h2>
          <p>
            Payments and applicable taxes are handled by Creem or Dodo Payments as Merchant of Record.
            For support, contact{" "}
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
