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
- *(待本地构建与生图实测完成后补充)*
