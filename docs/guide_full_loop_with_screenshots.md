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

## 阶段 3 ~ 阶段 6（待推进）
* **阶段 3**：推送 GitHub + Vercel 部署 + Cloudflare 绑定 `imgtest.8i8i.top` + Turnstile 人机校验与限流
* **阶段 4**：Creem + Dodo Payments 双支付通道沙箱与 Webhook 幂等加积分
* **阶段 5**：合规页（Privacy/Terms/Refund）+ Resend 邮件 + 基础 SEO 与统计
* **阶段 6**：全链路终验与踩坑复盘定稿
