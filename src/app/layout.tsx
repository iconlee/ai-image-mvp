import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Image MVP — 全链路商业闭环测试站",
  description: "基于 Next.js + Vercel + Cloudflare + Supabase + 双支付通道的海外 AI 生图测试站",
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
