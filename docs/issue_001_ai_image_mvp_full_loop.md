# Issue 001：海外 AI 生图独立站全链路商业闭环验证（MVP）

- **项目目录**：`D:\dev\ai-image-mvp`（完全独立于 `D:\dev\myframe8`，不污染主仓）
- **GitHub 账号**：`23368266@qq.com`
- **创建时间**：2026-12-14
- **当前状态**：`阶段 3 已公网验收通过；阶段 3.5（Google + GitHub + 邮箱三合一 OAuth 登录）进行中，已交接至机器 240（/Users/codex/dev/ai-image-mvp）继续推进`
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

### 阶段 3.5：Google + GitHub + 邮箱三合一登录（当前断点，交接至 240 继续）
- [x] 前端登录弹框新增 Google / GitHub 一键 OAuth 按钮（保留邮箱密码登录），已提交并自动部署至 Vercel（commit `c130e79`）
- [x] Supabase `Auth -> URL Configuration` 配置 `Site URL = https://imgtest.8i8i.top`，添加 Redirect URLs `https://imgtest.8i8i.top/auth/callback` 与 `http://localhost:3010/auth/callback`（已截图 `docs/screenshots/s3_07_supabase_url_config.png`）
- [x] 创建 GitHub OAuth App `AI Image MVP`（App ID `4117995`，地址 `https://github.com/settings/applications/4117995`，Client ID 前缀 `Ov23librzl`，Callback URL `https://zigcjjrjfksiltvkhmhw.supabase.co/auth/v1/callback`，已截图 `docs/screenshots/s3_08_github_oauth_app.png`）
- [ ] **待完成 1（GitHub Provider）**：在 GitHub OAuth App `4117995` 完成 sudo 验证生成 Client Secret → 填入 Supabase `Auth -> Providers -> GitHub` 并启用保存 → 脱敏截图 `s3_09_supabase_github_enabled.png`
- [ ] **待完成 2（Google Provider）**：在 Google Cloud Console 创建/选择项目 → 配置 External OAuth 同意屏幕并发布（仅基础 email/profile 无需审核）→ 创建 Web 应用 OAuth 客户端（Authorized JS Origin：`https://imgtest.8i8i.top`，Redirect URI：`https://zigcjjrjfksiltvkhmhw.supabase.co/auth/v1/callback`）→ 脱敏截图 `s3_10_gcp_oauth.png` → 填入 Supabase `Auth -> Providers -> Google` 并启用保存 → 脱敏截图 `s3_11_supabase_google_enabled.png`
- [ ] **待完成 3（线上验收与文档更新）**：在 `https://imgtest.8i8i.top` 验证 Google + GitHub + 邮箱三合一登录流（截图 `s3_12_prod_3in1_login.png`），同步更新 `docs/guide_full_loop_with_screenshots.md` 与 `docs/pitfalls_log.md`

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
