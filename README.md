# KoalaGrow 🐨

个人学习记录网站。设计文档见 `docs/superpowers/specs/`，实施计划见 `docs/superpowers/plans/`。

## 开发

```bash
npm install
npm run dev        # http://localhost:3000
```

首次使用生成本地密码（写入 .env.local，已 git 忽略）：

```bash
node scripts/hash-password.mjs "你的密码" > .env.local
```

> ⚠️ 部署到公网前必须重新生成密码与 SESSION_SECRET。

注意：hash-password.mjs 输出的 APP_PASSWORD_HASH 已为 @next/env 做了 `\$` 转义，勿手工去转义；SESSION_SECRET 变更会使所有会话失效。

服务器时区建议设为 Asia/Shanghai（事件日期按本地时区口径记录）。

## 测试与构建

```bash
npx vitest run   # 单元/集成测试
npm run build    # 生产构建
```

## 数据

SQLite 存于 `data/koala.db`（WAL 模式），已 git 忽略。schema 变更：
`npx drizzle-kit generate` 生成迁移，应用启动时自动执行。

## 功能（阶段 1 MVP）

- 单用户密码登录，全局拦截
- 学习池五状态：Inbox / Planned / In Progress / Completed / Paused
- 任务：标题/分类/标签/进度/Markdown 笔记/"？"卡壳区
- 子任务（带独立笔记）、资源链接
- 学习事件：日期 + 时长(可空) + memo；按日分组 timeline；可补录历史
- 首页控制台：今日总时长、快速 memo、继续学习、今日 Memo、学习池计数

阶段 2 起：热力图、正计时、一键复制(MD/JSON)、问题汇总页、memo 时间线、全局搜索；阶段 3：PWA、备份、部署。
