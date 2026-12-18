# Issue 001：海外 AI 生图独立站全链路商业闭环验证（MVP）

- **项目目录**：`D:\dev\ai-image-mvp`（完全独立于 `D:\dev\myframe8`，不污染主仓）
- **GitHub 账号**：`23368266@qq.com`
- **创建时间**：2026-12-14
- **当前状态**：`全链路商业闭环（阶段 0 ~ 阶段 6：Google OAuth、Agnes AI 生图、Turnstile 防刷、Creem + Dodo 双支付沙箱与幂等 Webhook、PAYMENT_MODE 切换、合规四件套、SEO、Cloudflare Analytics）均已公网 100% 实测验收通过！`
- **GitHub 仓库**：`https://github.com/iconlee/ai-image-mvp`（私有库，`main` 分支）
- **测试域名**：`imgtest.8i8i.top`
- **配套图文手册**：`docs/guide_full_loop_with_screenshots.md`（截图目录 `docs/screenshots/`）
- **配套踩坑文档**：`docs/pitfalls_log.md`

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
- [x] 确认 Agnes AI API Key 并安全写入 `D:\dev\ai-image-mvp\.env.local`（来自 BIZ `llm_api_key_` seed）
- [x] 在 `D:\dev\ai-image-mvp` 初始化 Next.js (App Router + TS + Tailwind) 工程（端口 `3010`）
- [x] 推送至 GitHub 新仓库（`iconlee/ai-image-mvp`）
- [x] 初始化 `docs/pitfalls_log.md` 踩坑记录文档（已持续记录阶段 0/1/2 真实踩坑）

### 阶段 1：最小生图闭环（本地跑通）
- [x] 实现统一 `ImageProvider` 抽象（支持 `agnes` / `pollinations` 切换）
- [x] 实现后端 `/api/generate` 生图接口与基础参数校验
- [x] 实现极简生图页面（输入 Prompt、选宽高比、Loading 状态、图片展示与下载）
- [x] `npm run build` 生产构建与 TypeScript 类型校验通过
- [x] **验收**：裸测 Agnes AI (`agnes-image-2.1-flash`) HTTP 200 成功返回高清 PNG 图片

### 阶段 2：Supabase 登录、数据库与积分（Credits）系统
- [x] 在 Supabase 创建 Organization（`iconlee's Org`）与 `ai-image-mvp` 项目（Ref: `zigcjjrjfksiltvkhmhw`），写入 `.env.local` 三个密钥
- [x] 编写完整数据库初始化脚本 `supabase/schema.sql`（含 `profiles`/`generations`/`orders`、RLS、显式 `GRANT`、新用户自动送 3 积分触发器、原子扣分/退分/幂等加分 RPC）
- [x] 实现前端邮箱密码注册/登录弹框、右上角实时积分余额、后端原子扣 1 积分与失败自动退分、个人历史记录画廊
- [x] **验收**：在 Supabase SQL Editor 执行 `schema.sql` & 关闭测试期 `Confirm email` → 浏览器注册 `mvp_61280@8i8i.top` → Agnes AI 真实出图（14.39s，`status=succeeded`）→ 数据库 `profiles.credits` 原子扣减生效 → 刷新页面历史画廊持久化展示 → 已沉淀 8 张步骤截图与图文手册 `docs/guide_full_loop_with_screenshots.md`

### 阶段 3：Vercel 上线 + Cloudflare 域名 + Turnstile 人机校验与限流
- [x] 将 GitHub 仓库 `iconlee/ai-image-mvp` 导入 Vercel，通过 `Import .env` 配置全套 10 项线上环境变量并完成部署（`ai-image-mvp-rust.vercel.app`）
- [x] 在 Cloudflare 为 `imgtest.8i8i.top` 配置 CNAME 指向 `ddc8c9968f4161d8.vercel-dns-017.com` 并开启橙云代理（Proxied）与自动 HTTPS
- [x] 在 Cloudflare 开通 **Turnstile** 获取 Site Key / Secret Key，前端嵌入校验组件（含提交后自动重置防重复），后端 `/api/generate` 强制向 Cloudflare 验签 Token
- [x] **验收**：通过 `https://imgtest.8i8i.top` 公网 HTTPS 正常访问并渲染 Turnstile 组件；伪造 Turnstile Token 请求 `/api/generate` 返回 HTTP `403 TURNSTILE_FAILED` 拦截；已沉淀阶段 3 图文手册与 4 条真实踩坑记录

### 阶段 3.5：Google + GitHub + 邮箱三合一登录（Google 已公网验收通过）
- [x] 前端登录弹框新增 Google / GitHub 一键 OAuth 按钮（保留邮箱密码登录），已提交并自动部署至 Vercel（commit `c130e79`）
- [x] Supabase `Auth -> URL Configuration` 配置 `Site URL = https://imgtest.8i8i.top`，添加 Redirect URLs `https://imgtest.8i8i.top/auth/callback` 与 `http://localhost:3010/auth/callback`（已截图 `docs/screenshots/s3_07_supabase_url_config.png`）
- [x] 在 Google Cloud Console 完成 Google Auth Platform 初始化、创建 Web 应用 OAuth 客户端（`690496026550-...apps.googleusercontent.com`，Authorized JS Origin `https://imgtest.8i8i.top`，Redirect URI `https://zigcjjrjfksiltvkhmhw.supabase.co/auth/v1/callback`）、补齐品牌页并点击 **发布应用**（已截图 `docs/screenshots/s3_10_gcp_oauth.png`）
- [x] 在 Supabase `Auth -> Providers -> Google` 填入凭证并启用保存，确认状态为 `ENABLED`（已截图 `docs/screenshots/s3_11_supabase_google_enabled.png`）
- [x] **公网验收**：在 `https://imgtest.8i8i.top` 点击 Google 一键登录 → `iconlee28@gmail.com` 授权 → 自动回调登录并建档赠送 **3 积分**（`/api/me` 返回 `200`，已截图 `s3_12_prod_3in1_modal.png`、`s3_13_prod_google_logged_in.png`，并更新图文手册与踩坑记录）
- [ ] *可选补充（GitHub Provider）*：GitHub OAuth App `4117995` 已建好，后续随时完成 sudo 验证生成 Secret 填入 Supabase 即可启用

### 阶段 4：双支付通道闭环（Creem + Dodo Payments 均已公网 100% 验收通过）
- [x] 注册并建店 **Creem (Test Mode)** 与 **Dodo Payments (Test Mode)**（居住地均如实选 `China`）；获取 Creem（`prod_2UtNWFz6lzYptJLmk7Bqv3`）与 Dodo（`pdt_0NuL3EHfPHYdHH0ViyNDc`）双通道全套 Test Key / Webhook Secret 并导入 Vercel
- [x] 抽象统一 `PaymentProvider` 层（`src/lib/payment/index.ts`），支持 Creem 与 Dodo 双通道热切换 + `PAYMENT_MODE=test|live` 环境变量一键切正式收款
- [x] 实现充值弹窗（50 Credits Pack / \$5）、`/api/checkout` 结账会话接口及个人充值订单列表
- [x] 实现 `/api/webhooks/creem`（HMAC-SHA256）与 `/api/webhooks/dodo`（Standard Webhooks）双独立验签与 `grant_order_credits` 幂等加积分
- [x] **公网验收（Creem + Dodo 双通道）**：
  - 伪造签名双接口均返回 `401 INVALID_SIGNATURE`；
  - Creem 与 Dodo 真实签名连发 2 次同订单均验证首次 `applied=true` 加 50 积分、重放 `applied=false` 零重复加分；
  - 公网弹窗双按钮同时亮起，分别成功跳转真实 Creem 与 Dodo 沙箱收银台（已沉淀 11 张阶段 4 截图）

### 阶段 5：合规页面、事务邮件与基础 SEO/监控
- [x] 补齐海外支付审核必查四件套并公网验通 HTTP `200`：`/privacy`、`/terms`、`/refund`、页脚联系邮箱 `iconlee28@gmail.com`
- [x] 补齐 `/robots.txt`、`/sitemap.xml` 与 `layout.tsx` OpenGraph / Twitter Meta 标签（公网全部返回 HTTP `200`）
- [x] 开通 **Cloudflare Web Analytics**（`imgtest.8i8i.top` Token `4adcc50bd4f64ec883eb630ecd99ccb4`，已嵌入 `layout.tsx` 并截图 `s5_01_cloudflare_analytics.png`）
- [x] 实现 **`PAYMENT_MODE=test|live`** 服务端沙箱/正式切换与前端模式徽章，并封装 **Resend** 支付确认邮件模块（`src/lib/email/resend.ts`）接入双 Webhook（填入 `RESEND_API_KEY` 至 Vercel 即刻热激活）

### 阶段 6：全链路端到端实测与踩坑复盘定稿
- [x] 走完完整用户旅程：自定义域名 `https://imgtest.8i8i.top` 访问 → Turnstile 校验 → Google 一键登录领 3 积分 → 生图扣分 → Creem & Dodo 双通道沙箱结账与真实 Webhook 幂等加分（账户余额实时增至 150 积分）→ 合规页与 SEO 全 200
- [x] 定稿 `docs/guide_full_loop_with_screenshots.md`（26 张脱敏实操截图）与 `docs/pitfalls_log.md`（16 条真实踩坑避坑指南）并全部推送至 `iconlee/ai-image-mvp`

---

## 三、风险与未完成项跟踪

| 风险项 | 应对策略 |
| :--- | :--- |
| Agnes AI 额度耗尽或接口波动 | 内置 Pollinations 免费兜底 Provider，一行环境变量秒切 |
| Webhook 本地难以调试 | 先部署到 Vercel 预览/正式域名直接接收沙箱真实公网回调，并在日志记录验签结果 |
| 双支付通道回调字段差异 | 统一收敛到内部 `NormalizedPaymentEvent`，避免业务层散写两套订单逻辑 |
| 未完成项 | 当前断点在阶段 3.5（GitHub Client Secret + Google OAuth 配置），完成后按序推进阶段 4/5/6 |

---

## 四、跨机交接清单（供机器 240 接手必读）

> 以下均为**非敏感资源标识与红线约束**；真实密钥位于本机项目根目录 `.env.local`（`chmod 600`，不入 Git）以及 Vercel 生产环境变量中。

### 1. 已开通平台与资源标识
- **GitHub**：账号 `iconlee`（`23368266@qq.com`），仓库 `https://github.com/iconlee/ai-image-mvp`（Private），OAuth App `4117995`
- **Supabase**：Org `iconlee's Org`（slug `nqrgxvzabqkfctjcntbb`），项目 `ai-image-mvp`（Ref：`zigcjjrjfksiltvkhmhw`），OAuth 统一回调 `https://zigcjjrjfksiltvkhmhw.supabase.co/auth/v1/callback`
- **Vercel**：Team `icon-61c5`（`iconlee28-9444`），项目 `ai-image-mvp`（默认域名 `ai-image-mvp-rust.vercel.app`，已绑定 `imgtest.8i8i.top`）
- **Cloudflare**：账号 `Iconlee28@gmail.com`（Account ID `53f2e8bebb9e0c01804273d4e80d384b`），主域名 `8i8i.top`，CNAME `imgtest -> ddc8c9968f4161d8.vercel-dns-017.com`（Proxied 橙云），Turnstile Widget `ai-image-mvp`
- **Gmail**：`iconlee28@gmail.com`（用于接收各平台验证邮件）

### 2. 硬红线与协作约定
- **Cloudflare SSL 红线**：`8i8i.top` 全局 SSL 为 `Flexible`（其他业务子域名依赖），**严禁修改全局 SSL 模式**；`imgtest.8i8i.top` 已通过单域名 Configuration Rule `imgtest-ssl-full` 单独设为 `Full`，请保持不动。
- **工程隔离**：本项目独立于 BIZ 主仓（`myframe8`），本地开发端口固定为 `3010`，禁止污染 BIZ 仓库。
- **文档与脱敏要求**：每完成一个关键步骤，必须在 `docs/screenshots/` 保存**脱敏截图**（严禁露出 API Key / `sb_secret_` / OAuth Client Secret / Webhook Secret），并同步更新 `docs/guide_full_loop_with_screenshots.md` 和 `docs/pitfalls_log.md`。
- **讨论触发词**：若用户消息包含“讨论”，只做只读分析与方案讨论，不修改代码、文档或远端配置，等明确确认后再执行。
