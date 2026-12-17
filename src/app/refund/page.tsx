import Link from "next/link";

export const metadata = {
  title: "Refund Policy | AI Image MVP",
};

export default function RefundPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 px-4 py-12">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link href="/" className="text-sm text-indigo-400 hover:text-indigo-300">
          ← 返回首页 / Back to Home
        </Link>
        <h1 className="text-3xl font-bold text-white">Refund Policy / 退款政策</h1>
        <p className="text-sm text-slate-400">Last updated: December 17, 2026</p>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">1. 7-Day Unused Credit Refund</h2>
          <p>
            If you purchased a credit pack and have not used any credits from that order, you may request
            a full refund within 7 calendar days of purchase.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">2. Failed Generations</h2>
          <p>
            If an image generation fails due to an upstream provider error, the 1 credit deducted for that
            request is automatically refunded to your account balance immediately.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">3. How to Request a Refund</h2>
          <p>
            Email{" "}
            <a href="mailto:iconlee28@gmail.com" className="text-indigo-400 underline">
              iconlee28@gmail.com
            </a>{" "}
            with your account email and order ID. Refunds are processed back to your original payment method
            within 5–10 business days via Creem / Dodo Payments.
          </p>
        </section>
      </div>
    </main>
  );
}
