# KoalaGrow 设计文档

日期：2026-09-13
状态：已与用户确认

## 1. 项目定位

KoalaGrow 是一个**个人单用户学习记录网站**，部署在用户已有的阿里云服务器（自有域名，已有 nginx + HTTPS），适配电脑端网页与手机端 PWA。

它与 Obsidian 分工：本站负责**学习过程记录**（学习地图/曲线、事件、memo、卡壳问题），学完后由用户根据本站记录整理文章归档到 Obsidian 做长期知识管理。因此本站要尽量方便地记录学习细节。

数据存储用 SQLite（WAL 模式），数据安全是刚需：服务器每日备份保留 7 天，本机每日拉取保留 30 天。

## 2. 需求清单

来自用户草稿及确认问答：

- 学习池五状态：Inbox / Planned / In Progress / Completed / Paused
- 任务属性：标题、分类、标签、状态、进度(0-100)、大笔记(Markdown)、"？"卡壳区、子任务（每个子任务可带笔记）、资源链接；累计学习天数由事件自动统计；**不设**计划完成日期字段
- 学习事件：任务下按日期挂"时长(可空) + memo(可空)"，一天可多条；纯 memo 无时长也算当天有学习（热力图点亮）
- 快速 memo：首页选任务 + 输入文字 + 可选分钟数，一键打卡
- memo 时间线：按日期范围列表展示所有学习 memo
- 计时：支持录入单次学习时长，或正计时（详见 §6）
- 首页为控制台样式（详见 §5），显示当天总学习时间
- GitHub 风格热力图统计
- 全局搜索
- 一键复制：任务全部数据格式化为 Markdown / JSON 两种格式（可切换），便于复制给 AI 回顾
- "？"汇总：首页聚合所有任务卡壳内容，有汇总页可一键复制全部，供批量问 AI
- PWA：手机可安装到主屏
- 备份与同步：详见 §8

## 3. 已确认的关键决策

| 决策点 | 结论 |
|---|---|
| 技术栈 | 用户前端较熟（Vue/React 均可），选定 **React / Next.js** |
| 架构 | **Next.js 全栈单体**（一个代码库、一个进程、一种语言） |
| 认证 | 单用户密码登录，公网必须登录才能访问 |
| 备份 | 服务器每日备份保 7 天 + 本机（Mac）每日定时拉取保 30 天 |
| 服务器环境 | 已有 nginx + HTTPS 证书，域名已解析 |
| 模糊点解读 | 见 §4 注 |

## 4. 技术栈

| 层 | 选型 | 理由 |
|---|---|---|
| 框架 | Next.js（App Router）+ TypeScript | 全栈单体，类型前后端共享 |
| 数据库 | SQLite（better-sqlite3，WAL）+ Drizzle ORM | 轻量；schema 即 TS；drizzle-kit 迁移 |
| 样式 | Tailwind CSS | 控制台式 UI 快速迭代 |
| 认证 | 密码（bcrypt 哈希存 .env）+ HMAC 签名 HttpOnly Cookie；middleware 全局拦截；登录失败限速 | 简单够用 |
| PWA | manifest + 手写极简 Service Worker（仅缓存应用外壳） | 少依赖；数据录入需在线 |
| 热力图 | 自绘 SVG/CSS，不引图表库 | GitHub 风格完全可控 |
| 工具库 | zod（校验）、date-fns（日期）、lucide-react（图标） | — |

数据读取模式：页面初始加载由 Server Components 直读数据库；交互操作走 Route Handlers 的 REST API（同时可供用户日后用 curl/脚本自动打卡）。

## 5. 数据模型

### tasks 学习任务

| 字段 | 类型 | 说明 |
|---|---|---|
| id | integer PK | |
| title | text | 标题 |
| category | text | 分类 |
| tags | text (JSON 数组) | 标签 |
| status | text | inbox / planned / in_progress / completed / paused |
| progress | integer | 0–100，手动滑条 |
| notes | text | 大笔记，Markdown |
| questions | text | "？"卡壳区，Markdown |
| created_at / started_at / completed_at / updated_at | timestamp | started_at 于首次进入 in_progress 时写入；completed_at 于完成时写入 |

> 注（已确认）：**无** target_date 字段；累计学习天数 = 该任务学习事件覆盖的不同日期数，实时统计。

### subtasks 子任务

`id, task_id(FK), title, done(boolean), notes(text), sort_order`

### resources 资源链接

`id, task_id(FK), title, url, note(可空), sort_order`

### learning_events 学习事件

`id, task_id(FK), event_date(YYYY-MM-DD), duration_min(可空), memo(可空), source('manual'|'timer'), created_at`

索引：`(task_id, event_date)`、`(event_date)`。一天可多条。纯 memo（时长空）也标记当天活跃。

### timers 计时器（全局单例）

`id(固定为1), task_id(FK), started_at`

## 6. 页面与功能

### 6.1 页面清单

| 路由 | 页面 | 要点 |
|---|---|---|
| `/login` | 登录 | 密码 |
| `/` | 首页控制台 | 见 6.2 |
| `/tasks` | 学习池列表 | 按状态/分类/标签筛选 + 搜索框；卡片：标题、进度条、标签、最近学习时间、累计天数 |
| `/tasks/[id]` | 任务详情 | 核心编辑页，见 6.3 |
| `/questions` | 问题汇总 | 未完成任务的非空"？"按任务分组；顶部一键复制全部 |
| `/memos` | memo 时间线 | 选日期范围，按天分组列 memo + 任务名 + 时长 |

### 6.2 首页控制台（按用户草稿布局）

- 问候语 + 日期
- 今日总学习时长（大数字；含进行中计时器的实时累加）
- 快速 memo 输入：任务选择器 + 文本 + 可选分钟数
- 热力图：滚动 12 个月（手机约 26 周）；按每日总分钟数分 5 档；纯 memo 日也算活跃；悬停显示日期/时长/memo 数
- Continue Learning：In Progress 且最近有学习事件的前 3 个任务 + 最近学到的点
- Today's Memos：今日所有事件 memo
- ❓ Questions：未解决"？"的任务数 + 摘要预览
- Learning Pool：五状态计数，点击跳转筛选列表

### 6.3 任务详情页

- 基本信息：标题、分类、标签、状态下拉、进度滑条（全部子任务勾完时提示"设为 100%？"，不自动改）
- 大笔记 Markdown 编辑器（带预览）
- 子任务清单：勾选、展开写各自笔记
- 资源链接列表（增删改排序）
- "？"卡壳区编辑
- 学习事件 timeline：按日期倒序分组（日 → 时长 + memo），可手动补录任意日期
- 计时开始/停止按钮、一键复制按钮（MD/JSON 切换）

### 6.4 计时器（正计时）

- 全局单计时器：开始即在服务器写 `task_id + started_at`，**关浏览器/锁屏继续走**
- 首页与任务页显示"计时中"卡片实时跳秒；开始新计时需先停当前
- 停止时弹窗可补 memo → 生成今天的学习事件（时长取整分钟，可修改）
- 安全阀：停止时超 8 小时须确认/修正；支持"放弃不计"

### 6.5 一键复制

同一任务数据两种格式，复制时切换：

- **Markdown**：`# Learning Task / ## Topic / ## Progress / ## Questions / ## What I learned(=notes) / ## Subtasks / ## Resources / ## Learning History / ## My current confusion`，其中 Questions 与 confusion 均来自 questions 字段（已确认合并）
- **JSON**：全字段 + 子任务 + 资源 + 全部学习事件

### 6.6 搜索

顶栏全局搜索：LIKE 匹配任务标题/笔记/"？"/子任务标题与笔记/memo，结果按类型分组（任务、子任务、memo）。个人数据量级下性能足够。

## 7. 错误处理

- 表单 zod 校验；API 返回明确 4xx 错误信息
- 计时冲突返回 409 + 当前计时信息
- 乐观并发：更新任务带 `updated_at` 比对，防止双端覆盖
- 登录失败通用报错 + 失败次数限速

## 8. 备份与同步

**服务器侧**（cron，每日 03:17）：
1. `sqlite3 koala.db ".backup <路径>"` 一致性快照（自动处理 WAL，不停机）
2. gzip 为 `koala-YYYYMMDD.db.gz` → `/var/backups/koalagrow/`
3. 保留最近 7 天，自动清理

**本机侧**（Mac，launchd 或 cron，每日定时）：
`rsync -az user@server:/var/backups/koalagrow/ ~/Backups/KoalaGrow/`，本地保留 30 天。

交付物：两个脚本 + 安装说明。

## 9. 部署

- 服务器装 Node 20 LTS；代码 `/opt/koalagrow`（git clone）
- systemd 守护 `next start`（127.0.0.1:3000，开机自启、崩溃拉起）
- 现有 nginx 加 server 块 `proxy_pass → 127.0.0.1:3000`，复用已有证书
- 密码哈希、会话密钥等敏感项放 `.env`（不进 git）
- 提供 `deploy.sh`：拉代码 → 装依赖 → 构建 → 重启

## 10. 测试策略

- **单元测试（Vitest）**：复制格式生成（MD/JSON）、热力图聚合分档、计时时长计算、累计天数统计、认证库
- **API 集成测试**：临时 SQLite 跑全流程（任务/事件 CRUD、计时器状态机、登录限速）
- **UI 手动验收**：电脑 + 手机浏览器实跑
- 核心纯逻辑 TDD

## 11. 实施分期

| 阶段 | 内容 | 验收标准 |
|---|---|---|
| 1 MVP | 数据模型 + 登录 + 任务/子任务/资源 CRUD + 学习事件与 memo + 学习池列表 + 任务详情页 + 基础首页 | 本地能完整记录学习 |
| 2 完善 | 热力图 + 计时器 + 一键复制 + 问题汇总页 + memo 时间线 + 全局搜索 + 控制台首页完整版 | 功能全部就绪 |
| 3 上线 | PWA + 备份脚本 + 部署阿里云 + nginx 配置 | 手机可安装、自动备份、公网可访 |

每期结束由用户验收一次。
