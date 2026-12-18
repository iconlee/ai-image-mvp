# 出海 AI SaaS 复盘与多站矩阵 / 多租户白嫖架构手册

> 本文沉淀自 `ai-image-mvp`（`https://imgtest.8i8i.top`）全链路实战，面向未来同时孵化 **3 ~ 50+ 个海外 AI 工具站**（生图、生音乐、生视频、垂直工具等）的复用与架构演进。

---

## 一、单站全链路复盘：打通的 8 条外部系统衔接

```text
访客 → Cloudflare (DNS / 单域名 SSL=Full / Web Analytics / Turnstile 防刷)
     → Vercel (托管 Next.js 15 全栈，GitHub push 自动部署 + 生产环境变量)
     → Google Cloud OAuth ↔ Supabase Auth (Google/邮箱一键登录 + 触发器自动送 3 积分)
     → Supabase PostgreSQL (profiles / generations / orders + 3 个原子扣/退/幂等加分 RPC)
     → AI Provider 抽象层 (Agnes AI / Pollinations，失败自动退分)
     → Creem + Dodo Payments (双 MoR 通道 ↔ 双独立验签 Webhook ↔ 幂等自动加积分)
     → Resend (首次入账成功自动发双语收据邮件，重放不重发)
     → 合规四件套 (/privacy /terms /refund + 联系邮箱) + SEO (robots.txt / sitemap.xml / OG)
```

- **代码底座**：Next.js 15（App Router）+ React 19 + TypeScript + Tailwind CSS 3 + Supabase + Vercel + Cloudflare。
- **沙箱 / 正式零改代码切换**：通过服务端环境变量 `PAYMENT_MODE=test|live` 自动切换 Creem / Dodo API 域名与前端状态徽章。

---

## 二、多站矩阵复用指南（复制仓库模式：做 3 ~ 10 个独立站）

### 1. 哪些 Key 能共用？哪些必须独立？

| 平台 / Key | 多站能否共用？ | 实战避坑建议 |
| :--- | :--- | :--- |
| **GitHub / Vercel / Cloudflare / Creem / Dodo / Resend 账号** | ✅ **账号共用** | 一个主账号统一管理所有项目 |
| **Supabase（URL / Anon / Service Key）** | ❌ **每站独立建库**（或改用下方“单底座多租户”） | 防止 A 站积分被 B 站消费、用户邮箱冲突、数据混杂 |
| **Google Cloud OAuth Client** | ⚠️ **同 GCP 项目下各建 1 个 Client** | 让登录弹窗显示各自产品名称（如 AI Music 而非 AI Image） |
| **Cloudflare Turnstile Key** | ✅ **可共用，建议各建 1 个** | 免费 100 万次/月，各自独立看防刷数据 |
| **Creem / Dodo（Product ID / Webhook Secret / Store）** | ❌ **Product ID 与 Webhook 必独立；正式收款建议按站建 Store** | 回调 URL 不同，且避免单个高拒付站点连坐封禁全部站点 |
| **Resend 发信账号** | ✅ **账号共用** | 免费版仅限 1 域名；多主域名需升套餐或换 AWS SES / Brevo |
| **AI 模型 Key（Agnes / Fal / Replicate / Suno）** | ✅ **同供应商 Key 可共用** | 按需配置到对应项目的环境变量即可 |

### 2. 代码差异：80% 复用 vs 20% 定制（以“生图 → 生音乐”为例）

- **80% 原样复用**：`src/lib/supabase/*`、`src/middleware.ts`、`/auth/callback`、`TurnstileWidget`、`src/lib/payment/index.ts`、`/api/checkout`、`/api/webhooks/{creem,dodo}`、`src/lib/email/resend.ts`、合规三页、SEO 路由、数据库账本与 3 个原子 RPC。
- **20% 业务替换**：
  1. **Provider 层**：把 `image-provider.ts` 换成 `music-provider.ts`。⚠️ **关键差异**：生音乐/生视频耗时 30–120 秒，需从同步等待改为**异步任务模式**（`/api/generate` 扣分后提交任务秒回 `task_id` → 前端轮询 `/api/status` 或接模型商回调更新）。
  2. **业务表字段**：把 `generations` 的 `aspect_ratio`/`image_url` 替换为 `music_style`/`lyrics`/`duration_sec`/`audio_url`/`external_task_id`。
  3. **扣分权重**：按算力成本调整 `deduct_credits(userId, cost)`（如生图 1 分、生音乐 5 分），锁死 70%+ 毛利。
  4. **前端工作台**：画幅按钮 + `<img>` 替换为风格/歌词表单 + `<audio controls>` 播放器。

---

## 三、传统“1 站 1 项目”的 5 大免费版木桶短板

| 短板排序 | 平台 | 免费版硬限制 | 10 站痛点 |
| :--- | :--- | :--- | :--- |
| **#1 最快撞墙** | **Supabase Free** | 最多 **2 个活跃项目**；**7 天无流量自动休眠**；500MB DB / 5GB 流量 | 第 3 个站建不了；冷门站第 8 天访问报 500 |
| **#2 合规红线** | **Vercel Hobby** | **明令禁止商业用途**；全账号共享 100GB 流量；函数超时限制 | 挂正式收款有封号风险；1 站爆量拖死其余 9 站 |
| **#3 域名上限** | **Resend Free** | 免费版仅限 **1 个自定义域名**；3,000 封/月；新号易触发风控 | 10 个不同主域名绑不进去 |
| **#4 流量炸弹** | **Supabase Storage** | 仅 **1GB 存储 + 5GB 流量** | 存图片/MP3 几天就打穿免费出口流量 |
| **#5 风控连坐** | **Creem / Dodo** | \$0 月费，按笔抽佣（约 3.9%–4% + 固定小额） | 多站混用同 1 个 Store 有连坐断流风险 |

---

## 四、高阶玩法：像 BIZ 一样“单底座多租户（1 租户 = 1 个软件）”的终极白嫖栈

如果你借鉴 **BIZ 多租户架构**——**只部署 1 套代码底座，每个租户就是一个独立软件（绑定独立域名、独立主题、独立 AI 能力与扣分规则）**，上面的 1、2、3、4 号短板几乎全部原地消失！

### 核心路由原理（Host 驱动多租户）
- 所有域名（`img.8i8i.top`、`music.8i8i.top`、`brandA.com`、`brandB.com`）全部 CNAME 指到**同一个底座**；
- `middleware.ts` 读取请求头 `Host` → 查 `tenants` 配置表（品牌名、UI 模板、AI Provider、单次扣分、支付商品 ID）→ 动态渲染对应软件页面，所有业务数据统一带 `tenant_id` 隔离。

### 单底座多租户“\$0 终极白嫖栈”推荐组合

| 层级 | 推荐白嫖方案 | 免费额度与多租户优势 |
| :--- | :--- | :--- |
| **边缘托管 & 商用合规** | **Cloudflare Pages / Workers**（`@opennextjs/cloudflare`） | **允许商业用途 + 不限流量带宽**，彻底摆脱 Vercel Hobby 禁商用条款 |
| **多域名自动 HTTPS** | **Cloudflare for SaaS（Custom Hostnames）** | **免费送 100 个自定义域名自动签发 SSL**，100 个租户独立 `.com` 零配置接入 |
| **多租户数据库（方案 A）** | **1 个 Supabase Project + `tenant_id` 隔离** | 打破“最多 2 项目”限制；100 个租户共享活跃度，**永不触发 7 天休眠** |
| **多租户数据库（方案 B）** | **Turso（libSQL）** 或 **Cloudflare D1** | **Turso 免费送 500 个独立微库（9GB 存储）**，真正做到“1 个租户 1 个物理库”；**D1 免费 5GB + 每天 500 万次读** |
| **媒体文件存储** | **Cloudflare R2** | **10GB 免费存储 + 永久 \$0 出口流量费**，按 `/{tenant_id}/` 目录隔离图片/音频/视频 |
| **防刷 & 统计** | **Cloudflare Turnstile + Web Analytics** | Turnstile 100 万次/月免费；Web Analytics 免费无 Cookie |
| **身份认证** | **Google OAuth + Auth.js / BetterAuth**（或单 Supabase Auth） | 基础登录永久免费；多域名回调统一经主认证域名中转或逐域名配置 |
| **事务邮件** | **AWS SES** 或 **Brevo**（测试期母域名 `noreply@8i8i.top`） | 用不同发件人名称区分租户（`AI Music <noreply@8i8i.top>`）；起量后 AWS SES \$0.10/千封且不限域名数 |
| **收款通道** | **Creem + Dodo Payments 双通道** | 底座统一一套代码，`tenants` 表按租户存各自的 `product_id` 与独立 Store Webhook（`/api/webhooks/{provider}/{tenantId}`），防风控连坐 |

### 两段式演进成本对照
- **0 → 1 矩阵试错期（10 ~ 50 个子站）**：固定成本 **≈ \$0/月**（Cloudflare Workers + for SaaS + R2 + 单多租户 Supabase/Turso + `*.8i8i.top` 子域名）。
- **跑出爆款后的商业规模期**：固定成本 **≈ \$45/月**（Vercel Pro \$20 + Supabase Pro \$25，或继续留在 Cloudflare 全家桶低至 **\$5/月 Workers Paid**），随便 1 个站每月卖出 10 单 \$5 积分包即覆盖全部基建成本。
