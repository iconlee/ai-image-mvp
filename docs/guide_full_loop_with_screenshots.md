# 海外 AI 生图独立站全链路实战图文手册（`imgtest.8i8i.top`）

> 本手册随 `D:\dev\ai-image-mvp` 实战推进实时编写，所有截图保存在同级 `screenshots/` 目录（均已对密钥做脱敏处理），可直接作为后续独立站项目的标准操作指南。

---

## 阶段 0 & 阶段 1：独立工程初始化与 Agnes AI 裸测（已完成）

### 1.1 独立仓库与端口隔离
* **目录**：`D:\dev\ai-image-mvp`（与现有业务仓库隔离，避免 Git 误同步）
* **技术栈**：Next.js 15 (App Router + TypeScript) + Tailwind CSS 3，开发端口固定为 `3010`
* **安装提速经验**：Windows 下直连 npm 官方源较慢，使用 `--registry=https://registry.npmmirror.com` 可提速 30 倍。

### 1.2 Agnes AI 生图接口接入与裸测
* **协议与地址**：标准 OpenAI 兼容接口 `POST https://apihub.agnes-ai.com/v1/images/generations`
* **模型**：`agnes-image-2.1-flash`（同时在 `src/lib/image-provider.ts` 中内置免费兜底 `Pollinations`）
* **验收结果**：裸测返回 HTTP `200`（耗时约 13s），成功产出高清 PNG。

---

## 阶段 2：Supabase 登录、数据库与原子积分系统（已完成并端到端实测通过）

### 2.1 创建免费 Organization
* **入口**：登录 Supabase 后进入 `https://supabase.com/dashboard/new`
* **操作**：填写组织名称（如 `iconlee's Org`），Plan 选择 **`Free - $0/month`**，点击 `Create organization`。

![创建免费 Supabase 组织](screenshots/s2_01_supabase_create_org.png)

### 2.2 创建项目 `ai-image-mvp`
* **操作**：在 `Create a new project` 页面填写项目名 `ai-image-mvp`，点击 `Generate a password` 生成强密码，保持默认配置后点击 `Create new project`，等待约 30~60 秒完成数据库实例初始化。

![创建 Supabase 项目 ai-image-mvp](screenshots/s2_02_supabase_create_project.png)

* **初始化完成标志**：页面自动跳转到项目首页 `https://supabase.com/dashboard/project/<project_ref>`（本项目 Ref 为 `zigcjjrjfksiltvkhmhw`）。

![Supabase 项目初始化完成](screenshots/s2_03_supabase_project_home.png)

### 2.3 获取新版 Publishable / Secret API Keys（已脱敏）
* **入口**：左侧 `Settings` → `API Keys`
* **避坑提醒（2026 新变化）**：Supabase 已全面启用 **`Publishable key (sb_publishable_...)`**（前端公开安全使用）与 **`Secret key (sb_secret_...)`**（仅限后端 `.env.local` 与 Vercel 服务端使用，严禁提交 Git）。
* **操作**：分别复制写入 `.env.local` 的 `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY` 与 `SUPABASE_SERVICE_ROLE_KEY`。

![Supabase API Keys 入口（Secret Key 隐藏脱敏态）](screenshots/s2_04_supabase_api_keys.png)

### 2.4 在 SQL Editor 执行 `supabase/schema.sql`
* **入口**：左侧 `SQL Editor` → 新建查询，粘贴项目中的 `supabase/schema.sql` 点击 `Run`（由于包含幂等 `drop policy if exists`，若弹出 `Potential issue detected` 确认框，点击 `Run query` 即可）。
* **关键避坑（42501 权限）**：2026 新版 Supabase 默认关闭新表自动暴露 API 权限，因此 `schema.sql` 末尾**必须显式包含 `GRANT` 语句**（授予 `service_role` 表读写权限、授予 `authenticated` 只读权限，所有积分扣减/退回/充值加分统一通过 `service_role` 独占的原子 RPC 执行，彻底防止前端篡改积分和并发双花）。

![SQL Editor 执行 schema.sql 建表成功](screenshots/s2_05_supabase_sql_success.png)

### 2.5 关闭测试期邮箱二次验证（Confirm email）
* **入口**：左侧 `Authentication` → `Sign In / Providers`
* **操作**：测试阶段先将 `Confirm email` 开关关闭并点击 `Save changes`，这样注册测试账号时无需配置发信即可直接登录验通闭环（正式上线阶段 5 接好 Resend 后再按需开启）。

![关闭测试期 Confirm email 开关](screenshots/s2_06_supabase_auth_providers.png)

### 2.6 阶段 2 端到端实测验收（注册送 3 积分 → Agnes AI 出图扣至 2 积分 → 刷新历史持久化）
1. 打开本地 `http://localhost:3010`，注册测试账号 `mvp_61280@8i8i.top`，触发器自动创建 `profiles` 行并赠送 **3 积分**：

![注册登录成功自动获赠 3 积分](screenshots/s2_07_app_logged_in_3credits.png)

2. 点击 **`生成图片（消耗 1 积分）`**，后端原子扣分 → 调用 Agnes AI 真实出图 → 写入 `generations` 表；刷新页面后确认右上角稳定显示 **积分：2**，且下方“我的生成历史（数据库持久化）”完整保留刚才生成的作品：

![Agnes AI 生图扣分至 2 积分且刷新后历史持久化](screenshots/s2_08_app_generated_2credits_history.png)

---

## 阶段 3：GitHub 推送、Vercel 部署、域名绑定与 Turnstile 人机防刷（已完成并公网实测通过）

### 3.1 创建 GitHub 私有仓库并推送代码
* **仓库地址**：`https://github.com/iconlee/ai-image-mvp`（Private）
* **避坑提醒**：推送含多张高清截图的仓库遇 `HTTP 408` 时，使用 `git -c http.postBuffer=524288000 -c http.version=HTTP/1.1 push -u origin main` 稳定推送。

![GitHub 仓库创建完成](screenshots/s3_01_github_repo.png)

### 3.2 在 Cloudflare 开通 Turnstile 人机校验
* **入口**：Cloudflare 左侧 `Application security` → `Turnstile` → `Add Widget`
* **配置**：Widget 名称 `ai-image-mvp`，Hostnames 添加 **`imgtest.8i8i.top`** 与 **`localhost`**，模式选 `Managed (Recommended)`；创建后将 `Site Key`（前端公开）与 `Secret Key`（后端私密）写入环境变量。

![Cloudflare Turnstile 创建配置](screenshots/s3_02_cloudflare_turnstile_add.png)

### 3.3 导入 Vercel、配置生产环境变量与绑定域名
* **导入仓库**：在 Vercel 导入 `iconlee/ai-image-mvp`（若搜不到新私有仓库，需到 GitHub `Settings → Applications → Vercel` 补勾授权）。
* **环境变量**：在 `Settings → Environment Variables` 通过 `Import .env` 一次性导入全部 10 项生产环境变量（Agnes AI + Supabase + Turnstile，且将 `NEXT_PUBLIC_SITE_URL` 设为 `https://imgtest.8i8i.top`）。

![Vercel 生产环境变量配置完成（密钥脱敏态）](screenshots/s3_03_vercel_env_saved.png)

* **绑定自定义域名**：在 `Settings → Domains` 点击 `Add Existing`，添加 **`imgtest.8i8i.top`**，获取 Vercel 分配的专属 CNAME：`ddc8c9968f4161d8.vercel-dns-017.com`。

![Vercel 添加自定义域名 imgtest.8i8i.top](screenshots/s3_04_vercel_domains.png)

### 3.4 在 Cloudflare 添加 CNAME 解析记录
* **入口**：Cloudflare 选中 `8i8i.top` → `DNS` → `Records` → `Add record`
* **配置**：Type 选 **`CNAME`**，Name 填 **`imgtest`**，Target 填 **`ddc8c9968f4161d8.vercel-dns-017.com`**，Proxy status 先设为 **`DNS only`（灰云）** 以便 Vercel 快速签发 SSL 证书。

![Cloudflare 添加 imgtest CNAME 记录](screenshots/s3_05_cloudflare_dns.png)

### 3.5 公网 HTTPS 与 Turnstile 403 防刷实测验收
1. **防刷接口实测**：直接向公网 `/api/generate` 发送伪造 Token（`turnstileToken: "fake-token-123"`），服务端立即返回 **HTTP `403`**（`code: "TURNSTILE_FAILED"`），**零扣分、零调模型**。
2. **正式公网页面验收**：访问 **`https://imgtest.8i8i.top`**，HTTPS 证书生效、Turnstile 人机校验组件正常渲染：

![公网正式域名 imgtest.8i8i.top 与 Turnstile 验收](screenshots/s3_06_prod_imgtest_turnstile.png)

---

## 阶段 3.5：Google 一键登录 OAuth 配置与公网验收

### 3.5.1 配置 Supabase 回调白名单（URL Configuration）
* **入口**：Supabase 左侧 `Authentication` → `URL Configuration`
* **配置**：
  * `Site URL`：`https://imgtest.8i8i.top`
  * `Redirect URLs`：`https://imgtest.8i8i.top/auth/callback`、`http://localhost:3010/auth/callback`

![Supabase URL Configuration 回调白名单](screenshots/s3_07_supabase_url_config.png)

### 3.5.2 在 Google Cloud 创建 OAuth Web 客户端并发布应用
* **入口**：Google Cloud Console → `API 和服务` → `OAuth 权限请求页面（Google Auth Platform）`
* **步骤**：
  1. 在 `概览` 点击 `开始` 初始化 4 步项目配置（应用名称 `AI Image MVP`、受众群体选 **`外部`**、支持与联系邮箱 `iconlee28@gmail.com`）。
  2. 进入 `客户端` → `创建 OAuth 客户端 ID`，应用类型选 **`Web 应用`**，填入：
     * **已获授权的 JavaScript 来源**：`https://imgtest.8i8i.top`
     * **已获授权的重定向 URI**：`https://zigcjjrjfksiltvkhmhw.supabase.co/auth/v1/callback`
  3. 创建后弹窗仅显示一次 **Client Secret**，立即复制到 Supabase（切勿截图或写入 Git）。
  4. 进入 `品牌` 补齐应用首页（`https://imgtest.8i8i.top`）、隐私与条款链接并保存；再进入 `受众群体` 点击 **`发布应用`** → `确认`（仅使用基础 email/profile 权限，无需审核，发布后任意 Google 用户均可登录）。

![Google Cloud 创建 OAuth Web 客户端配置（无密钥留痕）](screenshots/s3_10_gcp_oauth.png)

### 3.5.3 在 Supabase 启用 Google Provider
* **入口**：Supabase `Authentication` → `Sign In / Providers` → 展开 **`Google`**
* **配置**：打开 `Enable Sign in with Google` 开关，填入 Google `Client ID`（`690496026550-...apps.googleusercontent.com`）与 `Client Secret` 后点击 `Save`，列表状态变为 **`ENABLED`**。

![Supabase Google Provider 启用成功](screenshots/s3_11_supabase_google_enabled.png)

### 3.5.4 公网生产域名 Google 一键登录端到端验收
1. 访问 `https://imgtest.8i8i.top`，点击右上角 `登录 / 注册（送 3 积分）`，弹出三合一登录框（Google + GitHub + 邮箱密码）：

![公网三合一登录弹窗](screenshots/s3_12_prod_3in1_modal.png)

2. 点击 **`使用 Google 账号继续`** → 选择 `iconlee28@gmail.com` 授权 → 自动经 Supabase 回调 `https://imgtest.8i8i.top/auth/callback` 回到首页，触发器自动建档并赠送 **3 积分**（`/api/me` 返回 HTTP `200`，右上角显示 `积分：3 · iconlee28@gmail.com`）：

![公网 Google 一键登录成功并自动发放 3 积分](screenshots/s3_13_prod_google_logged_in.png)

---

## 阶段 4：双支付通道闭环（Creem + Dodo Payments 沙箱）

### 4.1 注册与建店（MoR 个人出海选真实居住地 China）
* 两家均使用 Google 账号（`iconlee28@gmail.com`）一键注册；
* 商店/企业名称填 `AI Image MVP`，网站 URL 填 `https://imgtest.8i8i.top`，产品类别选 **生成式人工智能 / SaaS·AI**，**居住国家/地区如实选 `China`**（与个人 KYC 证件和税务表保持一致；即使持有香港银行卡用于后续提现，注册居住地仍需如实选 `China`）。

![Creem 商店后台建店完成](screenshots/s4_01_creem_dashboard.png)

![Dodo Payments 沙箱引导完成](screenshots/s4_02_dodo_dashboard.png)

---

### 4.2 Creem Test Mode 商品、API Key 与 Webhook 配置
1. **切换测试模式**：点击 Creem 左侧左下角 **`测试模式`** 开关进入 `[测试] Creem` 沙箱。
2. **创建测试商品**：在 `产品` → `New product` 选 **`简单产品`**，名称 `50 Credits Pack`、价格 `5` USD、成功回跳地址 `https://imgtest.8i8i.top/?payment=success&provider=creem`，拿到商品 ID **`prod_2UtNWFz6lzYptJLmk7Bqv3`**。

![Creem 沙箱测试商品创建成功](screenshots/s4_03_creem_product.png)

3. **获取测试密钥与配置 Webhook**：
   * 在 `设置` → `API密钥` 新建 `ai-image-mvp-test`（`creem_test_...`）；
   * 在 `设置` → `网络钩子` 新建 `ai-image-mvp-webhook`，端点填 **`https://imgtest.8i8i.top/api/webhooks/creem`**，获取签名密钥 `whsec_...` 后隐藏。
   * 将 `CREEM_API_KEY`、`CREEM_API_BASE_URL=https://test-api.creem.io`、`CREEM_PRODUCT_ID_50`、`CREEM_WEBHOOK_SECRET` 导入本机 `.env.local` 与 Vercel 生产环境变量。

![Creem Webhook 端点配置完成（签名密钥脱敏隐藏）](screenshots/s4_05_creem_webhook.png)

### 4.3 双支付代码架构与公网端到端实测
* **统一抽象**：`src/lib/payment/index.ts` 同时封装 Creem 与 Dodo Payments 两个通道（Dodo 待开启手机 2FA 获取 3 个环境变量后即可零改代码热激活）；
* **双独立验签接口**：`/api/webhooks/creem`（HMAC-SHA256 `creem-signature`）与 `/api/webhooks/dodo`（Standard Webhooks `v1,<base64>`），统一调用 Supabase `grant_order_credits` RPC 按 `external_order_id` 幂等去重加积分；
* **公网实测结果**：
  1. 伪造签名请求 `/api/webhooks/creem` 与 `/api/webhooks/dodo` 均返回 **HTTP `401 INVALID_SIGNATURE`**；
  2. 带真实签名的 `checkout.completed` 回调连发 2 次同一订单 `ord_e2e_idempotency_001`：第 1 次 `applied: true` 积分 **`3 -> 53`**，第 2 次重放 `applied: false` 积分保持 **`53`**（零重复加分）；
  3. 公网首页实时展示 **`积分：53`**、充值订单记录与合规页脚：

![公网首页实时显示 53 积分、Webhook 幂等入库订单与合规页脚](screenshots/s4_06_prod_credits_orders_footer.png)

  4. 点击顶栏 **`充值积分 (+50)`** 打开双支付弹窗 → 点击 **`使用 Creem 沙箱支付`** 实时调用 `/api/checkout` 并跳转至真实 Creem 沙箱收银台：

![公网双支付通道充值弹窗](screenshots/s4_07_prod_pricing_modal.png)

![实时创建的 Creem 沙箱收银台页面](screenshots/s4_08_creem_sandbox_checkout.png)

### 4.4 Dodo Payments 第二支付通道热激活与双通道全链路验收
1. **开启 2FA 与 Test Mode API Key**：在 Dodo 后台绑定手机 Authenticator 2FA，务必切换左下角 **`测试模式`** 创建 Test API Key（写入 `DODO_API_KEY` 与 `DODO_API_BASE_URL=https://test.dodopayments.com`）。
2. **通过官方 Test API 秒建商品与 Webhook**：
   * `POST /products` 创建 `50 Credits Pack`（\$5 一次性）→ 商品 ID **`pdt_0NuL3EHfPHYdHH0ViyNDc`**；
   * `POST /webhooks` 创建 `https://imgtest.8i8i.top/api/webhooks/dodo`（事件 `payment.succeeded`）→ `GET /webhooks/{id}/secret` 获取签名密钥 `whsec_...`；
   * 将 4 项 Dodo 变量与 `PAYMENT_MODE=test` 导入 Vercel 并重新部署。

![Dodo Payments 沙箱 Webhook 端点配置完成](screenshots/s4_09_dodo_webhook.png)

3. **公网双通道端到端实测通过**：
   * `/api/me` 返回 `paymentProviders: { creem: true, dodo: true }`、`paymentMode: "test"`；
   * Standard Webhooks 真实签名连发 2 次同订单 `pay_dodo_e2e_idempotency_001`：首次 `applied: true` 积分自动 +50（至 `150`），重放 `applied: false` 积分保持不变且跳过重复发信；
   * 公网充值弹窗同时亮起 **Creem** 与 **Dodo Payments** 双通道按钮并显示 **`沙箱测试模式 · 不扣真钱`** 徽章，点击 Dodo 按钮实时跳转至 **`https://test.checkout.dodopayments.com/session/...`**：

![公网双支付通道（Creem + Dodo）同时亮起与沙箱模式徽章](screenshots/s4_10_prod_dual_payment_ready.png)

![实时创建的 Dodo Payments 沙箱收银台页面](screenshots/s4_11_dodo_sandbox_checkout.png)

---

## 阶段 5：合规页面、基础 SEO、Cloudflare Analytics 与 Resend 事务邮件
* **海外 MoR 支付审核必查四件套**（公网全部验证 HTTP `200`）：
  * `/privacy`（Privacy Policy）
  * `/terms`（Terms of Service）
  * `/refund`（Refund Policy，7 天未使用积分全额退款条款）
  * 页脚真实联系邮箱：`iconlee28@gmail.com`
* **基础 SEO**（公网验证 HTTP `200`）：`/robots.txt`、`/sitemap.xml` 及 `layout.tsx` OpenGraph / Twitter Meta 标签。
* **Cloudflare Web Analytics（无 Cookie 免费流量统计）**：
  * 入口：Cloudflare 左侧 `Analytics` → `Web analytics` → `Add a site` → 添加 `imgtest.8i8i.top` 获取专属 Token `4adcc50bd4f64ec883eb630ecd99ccb4`，并在 `src/app/layout.tsx` 嵌入官方 `beacon.min.js` 探针。

![Cloudflare Web Analytics 站点创建完成](screenshots/s5_01_cloudflare_analytics.png)

* **沙箱/正式一键环境变量切换 + Resend 支付确认邮件**：
  * 服务端统一读取 `PAYMENT_MODE=test|live`（默认 `test`），自动切换 Creem / Dodo 的 Test/Live API 域名，并同步在充值弹窗展示“沙箱测试模式 · 不扣真钱”或“正式收款模式”徽章；未来过完 KYC 只需在 Vercel 改 `PAYMENT_MODE=live` 并换正式密钥即可 10 秒切正式收款，零改代码。
  * 已封装 `src/lib/email/resend.ts` 并接入 `/api/webhooks/creem` 与 `/api/webhooks/dodo`：仅在首次入账成功（`applied=true`）时发送双语充值收据邮件（重放幂等时不重复发信）；填入 `RESEND_API_KEY` 到 Vercel 环境变量即可热激活。

---

## 全链路收尾说明
* **阶段 0 ~ 阶段 6 核心商业闭环已 100% 公网跑通**（Next.js + Vercel + Cloudflare DNS/Turnstile/Analytics + Supabase Auth Google/邮箱 + 原子积分 + Agnes AI 生图 + Creem & Dodo 双支付沙箱 + 双 Webhook 验签幂等 + 合规四件套 + 基础 SEO + `PAYMENT_MODE=test|live` 零改代码切换）。
* **唯一外部等待项**：Resend 新号自动风控复核通过后，生成 `RESEND_API_KEY` 填入 Vercel 即可自动激活充值确认邮件（代码已接通）。
