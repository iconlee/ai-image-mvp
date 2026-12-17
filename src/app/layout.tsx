import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://imgtest.8i8i.top";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "AI Image MVP — 全链路商业闭环测试站",
  description: "基于 Next.js + Vercel + Cloudflare Turnstile + Supabase Auth + Creem/Dodo 双支付通道的海外 AI 生图独立站 MVP",
  openGraph: {
    title: "AI Image MVP — Fast AI Image Generator",
    description: "Generate high-quality AI images with Google sign-in, instant credits, and dual MoR payment gateways.",
    url: siteUrl,
    siteName: "AI Image MVP",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Image MVP — Fast AI Image Generator",
    description: "Generate high-quality AI images with instant credits.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
