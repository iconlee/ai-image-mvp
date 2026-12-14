# Issue 001：海外 AI 生图独立站全链路商业闭环验证（MVP）

- **项目目录**：`D:\dev\ai-image-mvp`（完全独立于 `D:\dev\myframe8`，不污染主仓）
- **GitHub 账号**：`23368266@qq.com`
- **创建时间**：2026-12-14
- **当前状态**：`阶段 0 & 阶段 1 代码与构建已就绪（待填 AGNES_API_KEY 实测出图与推送 GitHub）`
- **测试域名**：`imgtest.8i8i.top`
- **配套踩坑文档**：`D:\dev\ai-image-mvp\docs\pitfalls_log.md`

---

## 一、核心目标与边界

用一个极低成本（目标硬件/平台支出接近 \$0）的 **AI 生图测试网站**，亲手跑通海外独立站 SaaS 的**全链路商业闭环**，沉淀出可直接复用的项目脚手架与完整《实战踩坑手册》：

1. **前端与全栈托管**：Next.js (App Router + TypeScript + Tailwind CSS) + GitHub + Vercel 自动部署。
2. **域名与安全防护**：Cloudflare 免费版 DNS/CDN + **Cloudflare Turnstile** 人机防刷校验 + 接口限流。
3. **用户体系与数据库**：Supabase（PostgreSQL + Auth 邮箱/Google 登录 + Storage 图片持久化 + 原子积分扣减）。
4. **AI 生图接口（可插拔 Provider）**：
   - 默认接入 **Agnes AI**（`agnes-image-2.1-flash`，OpenAI 兼容协议 `https://apihub.agnes-ai.com/v1`）与免费兜底 **Pollinations**；
   - 预留抽象 `ImageProvider` 接口，随时一键切换任意模型。
5. **双支付通道闭环（Dual Payment Gateways）**：
   - 同时对接 **Creem** + **Dodo Payments**（先走 Sandbox 沙箱全流程验通）；
   - 实现统一 `PaymentProvider` 抽象、双独立 Webhook 验签接口、订单幂等去重入库与自动加积分，支持 1 秒热切换主备通道。
6. **合规、邮件与监控**：Privacy / Terms / Refund 合规页 + Resend 邮件通知 + Cloudflare Web Analytics / GSC 接入。

---

## 二、分阶段任务清单与验收标准

### 阶段 0：外部平台账号、域名与独立工程初始化
- [x] 在 Ego Lite 中完成 **Vercel、Supabase、Cloudflare** 三个平台登录确认
- [x] 确认 Cloudflare 中可用的测试域名：`imgtest.8i8i.top`（基于已有主域名 `8i8i.top`）
- [ ] 确认 Agnes AI API Key 并填入 `D:\dev\ai-image-mvp\.env.local`
- [x] 在 `D:\dev\ai-image-mvp` 初始化 Next.js (App Router + TS + Tailwind) 工程（端口 `3010`）
- [ ] 推送至 GitHub 新仓库（`iconlee/ai-image-mvp`）
- [x] 初始化 `docs/pitfalls_log.md` 踩坑记录文档（已记录 3 条阶段 0 真实踩坑）

### 阶段 1：最小生图闭环（本地跑通）
- [x] 实现统一 `ImageProvider` 抽象（支持 `agnes` / `pollinations` 切换）
- [x] 实现后端 `/api/generate` 生图接口与基础参数校验
- [x] 实现极简生图页面（输入 Prompt、选宽高比、Loading 状态、图片展示与下载）
- [x] `npm run build` 生产构建与 TypeScript 类型校验通过
- [ ] **验收**：在 `http://localhost:3010` 填入 `AGNES_API_KEY` 实测 Agnes AI 出图并下载

### 阶段 2：Supabase 登录、数据库与积分（Credits）系统
- [ ] 在 Supabase 创建项目，配置 Auth（邮箱登录 / Google OAuth）
- [ ] 创建数据库表并配置 RLS 策略：
  - `profiles`（`id`, `email`, `credits`, `created_at`）— 新用户触发器自动赠送 3 免费积分
  - `generations`（`id`, `user_id`, `prompt`, `provider`, `image_url`, `status`, `cost_credits`, `created_at`）
  - `orders`（`id`, `user_id`, `provider`, `external_order_id` 唯一索引, `amount_cents`, `currency`, `credits_added`, `status`, `raw_payload`, `created_at`）
- [ ] 实现原子扣积分（生图前校验并扣 1 积分，调用失败自动退回 1 积分）与个人历史记录展示
- [ ] **验收**：新注册账号自动获得 3 积分 → 生图扣至 2 积分 → 刷新页面历史记录仍在 → 模拟失败积分自动退回

### 阶段 3：Vercel 上线 + Cloudflare 域名 + Turnstile 人机校验与限流
- [ ] 将 GitHub 仓库导入 Vercel，配置线上环境变量并完成首次部署
- [ ] 在 Cloudflare 为选定域名配置 CNAME 指向 Vercel，开启代理与自动 HTTPS
- [ ] 在 Cloudflare 开通 **Turnstile** 获取 Site Key / Secret Key，前端嵌入校验组件，后端 `/api/generate` 强制向 Cloudflare 验签 Token
- [ ] 在 Cloudflare 配置基础 WAF Rate Limiting（单 IP 高频请求拦截）
- [ ] **验收**：通过自定义域名 HTTPS 正常访问；伪造/不带 Turnstile Token 直接 curl `/api/generate` 返回 `403` 拦截

### 阶段 4：双支付通道闭环（Creem + Dodo Payments 沙箱）
- [ ] 注册并获取 **Creem (Test Mode)** 与 **Dodo Payments (Test Mode)** 的 API Key 与 Webhook Secret
- [ ] 抽象统一 `PaymentProvider` 层，支持环境变量切换主通道或在结账页显式选择通道测试
- [ ] 实现定价页（如：50 积分包 \$5 / Pro 月付 \$10）与 `/api/checkout` 创建支付会话
- [ ] 实现 `/api/webhooks/creem` 与 `/api/webhooks/dodo`：
  - 严格验证 Webhook 签名（防伪造请求）；
  - 按 `external_order_id` 幂等去重（同一回调重发 3 次只加 1 次积分）；
  - 自动写入 `orders` 表并原子增加用户 `profiles.credits`
- [ ] **验收**：分别用 Creem 和 Dodo 沙箱测试卡完成支付 → Webhook 回调成功 → 订单落库 → 账号积分实时到账 → 重放同一 Webhook 不重复加分

### 阶段 5：合规页面、事务邮件与基础 SEO/监控
- [ ] 补齐海外支付审核必查四件套：`/privacy`、`/terms`、`/refund`、页脚真实联系邮箱
- [ ] 接入 **Resend**（绑定域名发信），支付成功后自动发送充值确认邮件
- [ ] 补齐 `robots.txt`、`sitemap.xml`、基础 OpenGraph Meta 标签与 Cloudflare Web Analytics
- [ ] **验收**：合规页可访问、支付沙箱触发真实测试邮件送达、分析面板可见真实访客数据

### 阶段 6：全链路端到端实测与踩坑复盘定稿
- [ ] 走完完整用户旅程：自定义域名访问 → Turnstile 校验 → 注册领 3 积分 → 生图扣分 → 积分耗尽触发付费墙 → Creem/Dodo 双通道沙箱充值 → 自动加分 → 再次生图
- [ ] 整理定稿 `docs/pitfalls_log.md`，沉淀所有报错、环境变量、Webhook 验签、跨域与风控避坑指南

---

## 三、风险与未完成项跟踪

| 风险项 | 应对策略 |
| :--- | :--- |
| Agnes AI 额度耗尽或接口波动 | 内置 Pollinations 免费兜底 Provider，一行环境变量秒切 |
| Webhook 本地难以调试 | 先部署到 Vercel 预览/正式域名直接接收沙箱真实公网回调，并在日志记录验签结果 |
| 双支付通道回调字段差异 | 统一收敛到内部 `NormalizedPaymentEvent`，避免业务层散写两套订单逻辑 |
| 未完成项 | 待完成阶段 0 外部平台登录与域名确认后进入编码阶段 |
