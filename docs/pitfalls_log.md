# 海外 AI 独立站全链路实战踩坑记录（持续更新）

> 本文件随 `D:\dev\ai-image-mvp`（目标域名：`imgtest.8i8i.top`）各阶段推进实时追加，记录每一次真实报错、配置盲区、验证结果与标准解法。

---

## 阶段 0：账号、域名与工程初始化

### 踩坑 0-1：Vercel 首次用 GitHub 登录报 `account_not_found`
- **现象 / 报错**：在 `https://vercel.com/login` 直接点击 `Continue with GitHub` 登录已有 GitHub 账号时，跳转回来报错：`Social Account is not yet connected to any Vercel user. Sign up?`
- **根因**：Vercel 将“首次注册（Sign Up）”和“已有账号登录（Log in）”严格区分，未曾绑定过该 GitHub 账号时不会自动创建账号。
- **最终解法**：点击页面的 **Sign Up** → 选择 **Hobby（免费个人版）** → 再点 `Continue with GitHub` 完成首次注册与关联。
- **避坑要点**：Supabase 支持在登录页直接用 GitHub 自动创建账号，但 Vercel 必须走 Sign Up 入口。

### 踩坑 0-2：本地端口与现有业务仓库隔离
- **现象 / 风险**：本地已有 `D:\dev\myframe8` 业务仓库（占用 `3008` 与 `5173` 端口），且支持全机器 `git add -A` 同步。
- **最终解法**：测试站完全独立建在 `D:\dev\ai-image-mvp`，开发端口固定为 `3010`，避免端口冲突与主仓污染。

### 踩坑 0-3：Windows 下 `npm install` 耗时偏长（11 分钟）
- **现象 / 报错**：首次执行 `npm install` 安装 104 个包耗时 11 分钟。
- **根因**：默认直连 npm 官方源（`registry.npmjs.org`），在跨境网络下下载和校验速度较慢。
- **避坑要点**：后续新增依赖时，可临时通过 `npm install --registry=https://registry.npmmirror.com` 加速，或使用 `pnpm` 缓存复用依赖包。

---

## 阶段 1：最小生图闭环（本地跑通）

### 经验 1-1：Agnes AI 生图裸测一次通过（标准 OpenAI 协议）
- **验证接口**：`POST https://apihub.agnes-ai.com/v1/images/generations`（模型：`agnes-image-2.1-flash`）
- **实测结果**：HTTP `200`，耗时约 13s，返回标准 `{ data: [{ url: "https://platform-outputs.agnes-ai.space/..." }] }`。
- **避坑要点**：`.env.local` 写入密钥后，Next.js dev server 需重启才能加载新增环境变量；且务必确认 `.env.local` 被 `.gitignore` 忽略，不提交明文 Key。

---

## 阶段 2：Supabase 登录、数据库与积分（Credits）系统

### 经验 2-1：国内镜像源提速 30 倍
- 使用 `npm install @supabase/supabase-js @supabase/ssr --registry=https://registry.npmmirror.com` 仅耗时 **19 秒**（对比之前直连官方源 11 分钟）。

### 避坑 2-2：严禁前端直接修改 `profiles.credits`
- **风险**：如果 RLS 允许前端用户 `UPDATE profiles`，用户可在浏览器 F12 直接给自己改成 99999 积分。
- **解法**：RLS 只开放 `SELECT`，所有扣分/退分/充值加分统一通过 `security definer` 的 PostgreSQL 原子 RPC（`deduct_credits` / `refund_credits` / `grant_order_credits`）并仅授权 `service_role` 在 Next.js 服务端调用；同时 `credits >= 0` 约束 + `WHERE credits >= p_amount` 彻底防止并发双花。

### 踩坑 2-3：新版 Supabase 关闭默认表权限导致 `42501 permission denied for table profiles`
- **现象 / 报错**：SQL Editor 建表成功且新用户注册成功，但页面显示 `积分：0`；后端排查 `service_role` 查询报错：`code: "42501", message: "permission denied for table profiles"`。
- **根因**：2026 新版 Supabase 创建项目时默认取消了 `Grant API access to new tables automatically`（收紧新表默认暴露），导致手动建的表默认没有对 `service_role` / `authenticated` 授予 `GRANT` 权限。
- **最终解法**：在 `supabase/schema.sql` 中显式补充：
  `grant usage on schema public to anon, authenticated, service_role;`
  `grant all privileges on table public.profiles, public.generations, public.orders to service_role;`
  `grant select on table public.profiles, public.generations, public.orders to authenticated;`
- **避坑要点**：以后写 Supabase 建表脚本，**务必显式写齐 `GRANT` 语句**，绝不依赖平台默认自动授权。

### 踩坑 2-4：Supabase 新版 `sb_publishable_` / `sb_secret_` 密钥体系与 SQL 破坏性确认弹窗
- **现象**：2026 年 Supabase 新项目已默认使用 `Publishable key (sb_publishable_...)` 和 `Secret key (sb_secret_...)` 替代旧版 Legacy `anon/service_role` JWT（旧版将于 2027 年初退役）；另外 SQL 中包含 `drop policy if exists` 时 SQL Editor 会弹出 `Potential issue detected` 二次确认框，需点击 `Run query` 才会真正执行。

---

## 阶段 3：GitHub 推送、Vercel 部署与 Cloudflare Turnstile 防刷

### 踩坑 3-1：HTTPS 推送含多张截图仓库遇 `HTTP 408` 断开
- **现象 / 报错**：首次 `git push -u origin main`（含 8 张 PNG 截图约 1.3MB）在跨境网络下报错：`RPC failed; HTTP 408 curl 22` / `unexpected disconnect while reading sideband packet`。
- **最终解法**：执行 `git -c http.postBuffer=524288000 -c http.version=HTTP/1.1 push -u origin main`，调大缓冲区并强制 HTTP/1.1，23 秒稳定推送成功。

### 避坑 3-2：Cloudflare Turnstile Token 为一次性凭证
- **风险**：前端校验通过拿到 `turnstileToken` 后，如果用户连续点两次“生成图片”而前端未重置 Widget，第二次请求会触发 Cloudflare `timeout-or-duplicate` 报错。
- **解法**：在 `TurnstileWidget.tsx` 中监听 `resetSignal`，每次请求结束（无论成功失败）自动调用 `window.turnstile.reset()` 刷新新 Token。

### 踩坑 3-3：Vercel 导入私有仓库报 `Could not access the repository`
- **现象 / 报错**：Vercel 已绑定 GitHub，但新建仓库 `ai-image-mvp` 搜不到或无法导入。
- **根因**：此前安装 Vercel GitHub App 时选择了 `Only select repositories`（仅授权了个别旧仓库），新建仓库默认不在授权列表中。
- **最终解法**：进入 `https://github.com/settings/installations` → 找到 `Vercel` 点 `Configure` → 改为 `All repositories` 或勾选新仓库点 `Save`。

### 踩坑 3-4：Cloudflare 绑定 Vercel 自定义域名时“先灰云签证书，再开橙云 + 单域名 SSL=Full 根治 `ERR_TOO_MANY_REDIRECTS`”
- **现象 / 报错**：
  1. 首次添加 CNAME 设为 `DNS only`（灰云）后 Vercel 秒签证书，但国内直连 Vercel 裸 IP 报 `ERR_CONNECTION_CLOSED`；
  2. 切换为 `Proxied`（橙云）后，由于主域名 `8i8i.top` 的全局 SSL 模式为 `Flexible`，Cloudflare 用 HTTP 回源找 Vercel，而 Vercel 强制 308 跳转回 HTTPS，导致浏览器报 **`ERR_TOO_MANY_REDIRECTS`** 死循环。
- **最终解法（零副作用）**：不改全局 `Flexible`（保护主域名下其他历史业务子域名），在 Cloudflare `Rules → Configuration Rules` 新建规则 `imgtest-ssl-full`：匹配 `(http.host eq "imgtest.8i8i.top")`，动作设 **`SSL = Full`**。
- **验证结果**：`GET https://imgtest.8i8i.top/`（`redirect: manual`）直接返回 **HTTP `200`**（零重定向），`POST /api/generate` 伪造 Token 返回 **HTTP `403 TURNSTILE_FAILED`**。

---

## 阶段 3.5：Google OAuth 一键登录配置

### 踩坑 3.5-1：新版 Google Auth Platform “发布应用”按钮默认置灰（disabled）
- **现象**：初始化完 4 步 Google Auth Platform 后，立刻进入 `受众群体（Audience）` 点击 `发布应用`，发现按钮是禁用状态。
- **根因**：新版 Google Cloud 要求必须先在 `品牌（Branding）` 页面填写至少“应用首页”等信息并保存，且创建 OAuth 客户端后，“发布应用”按钮才会解锁。
- **最终解法**：先创建 Web OAuth 客户端 → 在 `品牌` 补齐应用首页（`https://imgtest.8i8i.top`）、隐私与条款链接并保存 → 再回到 `受众群体` 点 `发布应用` → `确认`，即刻生效（仅申请基础 `email/profile` 权限无需人工审核）。

### 避坑 3.5-2：Google OAuth Client Secret 仅在创建弹窗显示一次
- **风险**：新版 Google Auth Platform 创建客户端弹窗明确提示“关闭此对话框后，您将无法再查看或下载客户端密钥”。
- **解法**：创建成功后**在关闭弹窗前**直接把 Client ID 与 Client Secret 写入 Supabase `Auth → Providers → Google`（注意新版 Supabase 的 Client IDs 控件是 `textarea[name="EXTERNAL_GOOGLE_CLIENT_ID"]`，支持逗号分隔多客户端），保存并确认列表变为 `ENABLED` 后再关弹窗。

---

## 阶段 4：双支付通道（Creem + Dodo Payments）

### 避坑 4-1：MoR 收款平台“居住国家/地区”必须如实填写（有港卡也不要乱选 Hong Kong）
- **常见误区**：部分个人出海开发者拥有香港银行卡，注册 Creem / Dodo 时误以为要把“居住国家/地区”选成 `Hong Kong` 或 `United States`。
- **风险**：注册地区绑定的是**商户主体身份与税籍（KYC 证件 + W-8BEN 税务表）**，后续开通 Live 收款审核时若无法提供香港身份证/香港公司 BR 或美国 SSN/EIN，会直接卡死或封号。
- **正确做法**：大陆个人身份如实选 **`China`**；提现收款账户（Payout）是独立配置，可通过同名香港银行卡或 Payoneer / Wise 中转。测试阶段全程走 **Test Mode 沙箱**，无需绑卡或上传证件。

### 踩坑 4-2：Dodo Payments 创建 API Key 强制开启 2FA 双重验证
- **现象**：在 Dodo Payments 测试模式点击 `创建 API 密钥` 时，系统拦截并弹出“设置双重身份验证以继续”（需邮箱 6 位验证码 + Authenticator 手机扫码 + 保存恢复码）。
- **解法与架构优势**：正因为本项目采用双支付通道解耦抽象（`src/lib/payment/index.ts`），Creem 无需手机 2FA 即可立刻拿到 Test API Key + Webhook Secret 跑通整套支付闭环；Dodo 完成手机 2FA 绑定并补齐环境变量后即刻零改代码热激活。

### 踩坑 4-2b：Dodo Payments 刷新页面可能切回 Live Mode 导致建出正式 Key
- **现象**：首次在 Dodo 建完 API Key 后调用 `https://test.dodopayments.com/products` 返回 `401 This API key is a live mode key. This environment accepts only test mode keys.`。
- **解法**：建测试密钥前务必确认顶部横幅显示 **`您当前处于测试模式`**（或点击左下角 **`测试模式`** 按钮），再在 Test Mode 下生成沙箱 API Key。

### 避坑 4-3：Webhook 验签必须使用原始字符串 `request.text()` 且配合数据库唯一索引幂等
- **风险**：若用 `await req.json()` 再 `JSON.stringify()` 验签，字段顺序或空格变化会导致 HMAC 签名永远校验失败；若未对 `external_order_id` 做数据库唯一约束，支付平台超时重试 Webhook 会导致用户被重复加分。
- **解法**：路由第一行用 `const rawBody = await req.text()` 配合 `crypto.timingSafeEqual` 验签，验签通过后再 `JSON.parse`，并调用 Supabase `grant_order_credits` RPC（`on conflict (external_order_id) do nothing`）保证同订单重放 N 次仅加 1 次积分。

---

## 阶段 5：Resend 事务邮件与监控

### 踩坑 5-1：Resend 新注册免费账号触发 `temporarily suspended` 自动风控
- **现象**：首次登录 Resend 后台顶部出现红色横幅 `Your account is temporarily suspended. Provide more information to reactivate it.`，此时 API Keys 与发信功能均被锁定。
- **根因**：Resend 对代理/跨境 IP 新注册账号有严格的反垃圾邮件自动拦截。
- **解法**：点击 `Open account review` 如实填写线上可访问域名（`https://imgtest.8i8i.top`，带完整的 `/privacy`、`/terms`、`/refund` 合规页）、**仅勾选 `Transactional` 与 `Notifications`（切勿勾选 `Marketing`）**，说明仅在支付 Webhook 成功后低频发送充值收据即可提交人工复核。业务代码侧对 `RESEND_API_KEY` 做优雅降级，确保未解封期间完全不阻断支付主流程。
