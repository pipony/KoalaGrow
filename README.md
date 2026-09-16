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

## 部署与运维

部署形态：阿里云 ECS + nginx + pm2（站点地址等私有信息放本机 `deploy/remote.conf`，不入库）。

- 日常部署：`./deploy/deploy.sh`
- 备份：服务器每日 03:17 自动备份（保 7 天，`/var/backups/koalagrow/`）；本机 launchd 每日 03:40 拉取（保 30 天，`~/Backups/KoalaGrow`）
- 手机安装：浏览器菜单选"添加到主屏幕"，以 PWA 全屏使用

一次性设置、备份恢复、证书与注意事项的完整 runbook 见 `deploy/README.md`。

## 功能（阶段 1 MVP）

- 单用户密码登录，全局拦截
- 学习池五状态：Inbox / Planned / In Progress / Completed / Paused
- 任务：标题/分类/标签/进度/Markdown 笔记/"？"卡壳区
- 子任务（带独立笔记）、资源链接
- 学习事件：日期 + 时长(可空) + memo；按日分组 timeline；可补录历史
- 首页控制台：今日总时长、快速 memo、继续学习、今日 Memo、学习池计数

## 功能（阶段 2 新增）

- 首页热力图：52 周学习活动，五档强度，悬停查看当日分钟与 memo 数
- 正计时：任务页"开始学习"，全局单计时器，关浏览器继续走；停止时补 memo（超 8 小时须填实际时长），可放弃不计
- 一键复制：任务详情页 MD/JSON 两种格式复制全部数据（给 AI 回顾用）
- 问题汇总：/questions 聚合所有未完成任务的"？"，可一键复制全部；首页有 ❓ 卡片
- Memo 时间线：/memos 按日期范围查看全部学习记录
- 全局搜索：顶栏搜索任务/子任务/memo
- 手动排序：子任务与资源可上下移动
- 学习池筛选：分类与标签 chips，可与状态组合

全部三阶段已交付。
