# KoalaGrow 阶段 3 实施计划（质量收尾 + PWA + 备份 + 上线）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 质量尾巴打包、PWA 可安装、每日备份（服务器 7 天 + 本机 30 天）、部署到阿里云并公网上线。

**Architecture:** T1-T2 代码质量收尾（在既有分层内小改）；T3 PWA（manifest/自绘 SW/脚本生成图标）；T4-T5 交付部署工件（备份脚本 + deploy.sh + nginx.conf + runbook，仿 BetterWe 模式：rsync 源码→服务器构建→pm2→nginx sites-available→certbot）；T6 由控制器会话逐步执行真实部署（含用户配合项：DNS A 记录）。

**Tech Stack:** 新增 devDependency：sharp（仅图标生成脚本本地用）。部署：pm2/nginx/certbot/rsync/crontab/launchd。

**Spec:** `docs/superpowers/specs/2026-09-13-koalagrow-design.md`（§8 备份、§9 部署、§11 阶段 3）+ BetterWe 参考实现（`/Users/huangxindi/ai/BetterWe/deploy/`）

## Global Constraints

- **硬约束（用户明确）：服务器 root@<服务器IP> 上有 betterwe 等其他应用——只新增文件，零接触现有配置**：独立 pm2 应用名 `koalagrow`、独立端口 3200（部署前探测确认空闲）、独立 nginx 站点文件 `sites-available/koalagrow`、不升级/不改动系统 Node、`nginx -t` 失败立即中止不 reload、rsync 一律 `--exclude` 保护远端 `data/`、`.env`、`node_modules`、`.next`
- 域名 `<域名>`（certbot 标准路径 `/etc/letsencrypt/live/<域名>/`）
- 敏感项不进 git：`.env.production`、备份文件；`scripts/hash-password.mjs` 输出的 `\$` 转义仅适用 @next/env
- 日期口径 date-fns 本地时区；部署环境须为 CST（Asia/Shanghai），T6 探测服务器 `date` 确认
- 测试 `npx vitest run`（当前 63 个基线）；提交 `feat|fix|chore|docs: 中文描述`
- PWA：HTTPS + manifest + 图标（192/512，maskable）+ 极简 SW（_next/static cache-first、导航 network-first、sw 自身 no-cache 由 nginx 保证）
- 备份：服务器每日 03:17（避开整点）保留 7 天；本机拉取保留 30 天

## 待用户确认的执行前参数（T6 前必须落定）

1. 域名确认 `<域名>` + 用户在 DNS 控制台加 A 记录 → <服务器IP>
2. 生产密码：执行时用 `openssl rand` 生成随机密码写入 `.env.production`（gitignored），明文一次性告知用户
3. 本地试用数据是否迁上服务器（默认：不迁，从空库开始）
4. 本机 launchd 自动备份是否安装（默认：装，每天 03:40 拉取）

---

### Task 1: 质量尾巴 A——错误处理统一、弹窗防误关、两处事务

**Files:**
- Modify: `src/components/SubtaskList.tsx`、`ResourceList.tsx`、`EventTimeline.tsx`、`QuestionList.tsx`、`TimerCard.tsx`、`NewTaskButton.tsx`
- Modify: `src/lib/services/timers.ts`、`subtasks.ts`（事务包裹）

**Interfaces:**
- Consumes: 既有组件 state 模式（prev 回滚 + setError）、`api()`
- Produces: 无新接口（行为加固）

- [ ] **Step 1: 错误处理统一（照既有 prev 回滚模式补齐）**

每处改动模式固定：操作前快照 → 乐观更新 → try/catch（catch 里 `setX(prev)` 回滚 + `setError((e as Error).message)`）→ finally 复位 busy。各操作**开头补 `setError("")`**（重试清旧错误）。逐处清单：

- `SubtaskList.tsx`：`add()`（失败恢复 items？add 失败无需回滚但要 setError + 保留输入）、`saveNotes` 内部 `SubtaskNotes` 的保存回调（在父组件 `saveNotes` 加 try/catch → setError）
- `ResourceList.tsx`：`add()`（同上）、`saveEdit()`（失败回滚 `setEditing(null)` 前保留 editing、items 不动 + setError）、`move()`（失败 setError，items 未改无需回滚）
- `EventTimeline.tsx`：`add()`（失败 setError 保留输入）、`move` 无、`remove()` 已有回滚——补开头 `setError("")`
- `QuestionList.tsx`：`saveQuestions` 已有 error；给 `add/remove/saveEdit` 补 prev 回滚（items 快照恢复）+ 开头 `setError("")`
- 所有上述组件的错误行已有渲染（`text-red-600`），无渲染的补一行

- [ ] **Step 2: TimerCard 弹窗防误关**

`TimerCard.tsx`：
- 遮罩 `onClick={() => setOpen(false)}` → `onClick={() => { if (!busy) setOpen(false); }}`
- "继续计时"按钮加 `disabled={busy}`
- "放弃不计"按钮加 `disabled={busy}`

`NewTaskButton.tsx`：
- Esc 监听器 `const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);` → `... e.key === "Escape" && !saving && setOpen(false);`（依赖数组加 `saving`）
- 遮罩 onClick 与"取消"按钮加 `!saving &&` / `disabled={saving}`

- [ ] **Step 3: 两处事务包裹（行为不变的重构，回归绿即过）**

`src/lib/services/timers.ts` `stopTimer`：把「insert 事件 + delete timers 行」包进事务：

```ts
db.transaction((tx) => {
  const [event] = tx
    .insert(learningEvents)
    .values({ ...same values })
    .returning()
    .all();
  tx.delete(timers).where(eq(timers.id, 1)).run();
  return event;
});
```

（drizzle better-sqlite3 同步事务：回调返回值即结果；`tx` 上同样 `.all()`/`.run()` 链尾。函数签名与返回 `{ event }` 不变。）

`src/lib/services/subtasks.ts` `moveSubtask` 与 `resources.ts` `moveResource`：两条 UPDATE 包进 `db.transaction((tx) => {...})`，其余逻辑不变。

- [ ] **Step 4: 回归验证**

Run: `npx vitest run`（63 全绿——事务为加固性重构，既有测试即行为断言）+ `npm run build` + `npx eslint src 2>&1 | tail -2` 0/0
手动冒烟（PORT=3100）：停服状态点勾选/删除 → 红色错误 + UI 回滚；计时停止弹窗保存中点遮罩不再关闭。

- [ ] **Step 5: Commit**

```bash
git add src
git commit -m "fix: 错误处理统一回滚/弹窗busy防误关/计时与排序事务化"
```

---

### Task 2: 质量尾巴 B——bundle 拆分、LIKE 统一、timers 测试补充、a11y

**Files:**
- Create: `src/lib/heatmap-levels.ts`、`src/lib/like.ts`、`tests/services-timers-extra.test.ts`
- Modify: `src/lib/services/heatmap.ts`、`search.ts`、`tasks.ts`、`src/components/Heatmap.tsx`、`CopyButton.tsx`、`CopyAllQuestionsButton.tsx`、`CopyQuestionButton.tsx`、`QuickMemo.tsx`

**Interfaces:**
- Produces:
  - `src/lib/heatmap-levels.ts`：`export type DayActivity`、`export function activityLevel(day)`（自 services/heatmap.ts 迁出；service re-export 保持兼容）
  - `src/lib/like.ts`：`export function escapeLike(q: string): string`（自 search.ts 迁出；search.ts re-export）

- [ ] **Step 1: 拆分 heatmap 纯逻辑出 client bundle**

`src/lib/heatmap-levels.ts`：

```ts
export type DayActivity = {
  date: string;
  minutes: number;
  eventCount: number;
  memoCount: number;
};

/** 0/1–15/16–30/31–60/61+ 分钟五档；纯 memo（0 分钟有事件）日=1 档 */
export function activityLevel(day: DayActivity): 0 | 1 | 2 | 3 | 4 {
  if (day.eventCount === 0) return 0;
  if (day.minutes <= 15) return 1;
  if (day.minutes <= 30) return 2;
  if (day.minutes <= 60) return 3;
  return 4;
}
```

`services/heatmap.ts`：删除本地定义，改 `import { activityLevel, type DayActivity } from "@/lib/heatmap-levels";` 并 `export { activityLevel } from "@/lib/heatmap-levels"; export type { DayActivity } from "@/lib/heatmap-levels";`（既有导入方不破）。`Heatmap.tsx` 改 `import { activityLevel, type DayActivity } from "@/lib/heatmap-levels";`。测试 `tests/services-heatmap.test.ts` 导入路径不动（经 re-export 仍可用）。

- [ ] **Step 2: escapeLike 抽公共模块 + listTasks 统一（TDD）**

`src/lib/like.ts`：`export function escapeLike(q: string): string { return q.replace(/[\\%_]/g, (m) => \`\\${m}\`); }`（自 search.ts 迁出，search.ts 改 re-export `export { escapeLike } from "@/lib/like";`）。

先加失败测试（`tests/services-tasks.test.ts` 追加）：

```ts
it("tag 含 LIKE 元字符时精确匹配（escapeLike 统一）", () => {
  const a = createTask(db, { title: "a", tags: ["100%"] });
  createTask(db, { title: "b", tags: ["100x"] });
  const list = listTasks(db, { tag: "100%" });
  expect(list.map((t) => t.title)).toEqual(["a"]); // 修复前会同时命中 b
});
```

`services/tasks.ts`：`import { escapeLike } from "@/lib/like";`，tag 过滤改
`sql\`${tasks.tags} LIKE ${'%"' + escapeLike(filters.tag) + '"%'} ESCAPE '\\\\'\``（注意 TS 字符串里 SQL 的 `ESCAPE '\'` 写作模板内 `ESCAPE '\\'`）。

- [ ] **Step 3: timers 测试补充（TDD，tests/services-timers-extra.test.ts）**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { format } from "date-fns";
import { createDb, type Db } from "@/db";
import { timers } from "@/db/schema";
import { createTask, getTaskDetail } from "@/lib/services/tasks";
import { stopTimer } from "@/lib/services/timers";
import { ConflictError } from "@/lib/errors";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "t" }).id;
});
function seedTimer(db: Db, taskId: number, startedAt: string) {
  db.insert(timers).values({ id: 1, taskId, startedAt }).run();
}

describe("stopTimer 补充边界", () => {
  it("事件归属正确的 taskId 且 eventDate 为本地今天", () => {
    seedTimer(db, taskId, new Date(Date.now() - 10 * 60_000).toISOString());
    const { event } = stopTimer(db, {});
    expect(event.taskId).toBe(taskId);
    const today = format(new Date(), "yyyy-MM-dd");
    expect([today]).toContain(event.eventDate); // 快照容跨午夜
  });
  it("恰好 480 分钟不触发安全阀；480 分钟以上触发", () => {
    seedTimer(db, taskId, new Date(Date.now() - 480.05 * 60_000).toISOString());
    expect(() => stopTimer(db, {})).toThrow(ConflictError);
    // 用显式时长通过（480 边界本身）：
    seedTimer(db, taskId, new Date(Date.now() - 480 * 60_000).toISOString());
    const { event } = stopTimer(db, { durationMin: 480 });
    expect(event.durationMin).toBe(480);
  });
});
```

（注意第一个 seed 前需先 delete timers 行避免唯一冲突——beforeEach 全新库无冲突。480.05min 未给时长应抛 ConflictError；480 整不 >480 不抛——但 round 后 480 == 480 不触发；两条分别验证。）

- [ ] **Step 4: a11y 打磨**

- `CopyButton.tsx`：两个格式按钮加 `aria-pressed={format === "md" | "json"}`；状态文案（"已复制 ✓"/"复制失败"）外包 `<span aria-live="polite">`
- `CopyAllQuestionsButton.tsx`、`CopyQuestionButton.tsx`、`QuickMemo.tsx`：状态文案处加 `aria-live="polite"`

- [ ] **Step 5: 回归 + Commit**

Run: `npx vitest run`（63+2=65 预期）+ `npm run build` + eslint 0/0。

```bash
git add src tests
git commit -m "refactor: 热力图纯逻辑出client包/LIKE转义统一/计时边界测试/a11y"
```

---

### Task 3: PWA——图标、manifest、Service Worker

**Files:**
- Create: `scripts/gen-icons.mjs`、`public/manifest.webmanifest`、`public/sw.js`、`public/icons/icon-{192,512,180,32}.png`（生成产物，入库）
- Modify: `src/app/layout.tsx`（metadata manifest + SW 注册）、`package.json`（devDep sharp + script）
- Modify: `src/components/TopBar.tsx` 或 `(app)/layout.tsx`（无需——SW 注册放根 layout）

**Interfaces:**
- Produces: `/manifest.webmanifest`、`/sw.js`、`/icons/icon-*.png` 可公网访问；layout `<meta name="theme-color" content="#F97316">`

- [ ] **Step 1: 安装 sharp 并写图标生成脚本**

`npm i -D sharp`；`scripts/gen-icons.mjs`（几何极简考拉：橙底圆角方 + 两只半圆耳朵 + 白色圆点眼鼻——纯 SVG 几何无字体依赖）：

```js
// 生成 PWA 图标：node scripts/gen-icons.mjs（产物入库 public/icons/）
import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("public/icons", { recursive: true });

// 图形居中并留 10% 安全边距（maskable）。512 画布上绘制，其余尺寸缩放。
const svg = (size) => {
  const s = size, m = s * 0.1; // margin
  const ear = s * 0.20;        // 耳朵半径
  const head = s * 0.30;       // 头半径
  const cx = s / 2, cy = s / 2 + s * 0.02;
  const eyeR = s * 0.035, noseR = s * 0.05;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${s * 0.22}" fill="#F97316"/>
  <circle cx="${cx - head * 0.78}" cy="${cy - head * 0.82}" r="${ear}" fill="#FB923C"/>
  <circle cx="${cx + head * 0.78}" cy="${cy - head * 0.82}" r="${ear}" fill="#FB923C"/>
  <circle cx="${cx - head * 0.78}" cy="${cy - head * 0.82}" r="${ear * 0.45}" fill="#FDBA74"/>
  <circle cx="${cx + head * 0.78}" cy="${cy - head * 0.82}" r="${ear * 0.45}" fill="#FDBA74"/>
  <circle cx="${cx}" cy="${cy}" r="${head}" fill="#FFF7ED"/>
  <circle cx="${cx - head * 0.42}" cy="${cy - head * 0.18}" r="${eyeR}" fill="#1F2937"/>
  <circle cx="${cx + head * 0.42}" cy="${cy - head * 0.18}" r="${eyeR}" fill="#1F2937"/>
  <ellipse cx="${cx}" cy="${cy + head * 0.28}" rx="${noseR}" ry="${noseR * 1.3}" fill="#1F2937"/>
</svg>`;
};

for (const size of [512, 192, 180, 32]) {
  await sharp(Buffer.from(svg(size))).png().toFile(`public/icons/icon-${size}.png`);
  console.log(`public/icons/icon-${size}.png`);
}
```

`package.json` scripts 加 `"icons": "node scripts/gen-icons.mjs"`。运行 `npm run icons` 生成 4 个 PNG。

- [ ] **Step 2: manifest（public/manifest.webmanifest）**

```json
{
  "name": "KoalaGrow 学习记录",
  "short_name": "KoalaGrow",
  "description": "个人学习地图：任务、计时、热力图与复盘",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#FFF7ED",
  "theme_color": "#F97316",
  "lang": "zh-CN",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
```

- [ ] **Step 3: Service Worker（public/sw.js，手写极简）**

```js
// KoalaGrow 极简 SW：静态资源 cache-first、导航 network-first 兜底缓存、API 永不缓存
const VERSION = "koalagrow-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.method !== "GET") return;

  if (url.pathname.startsWith("/_next/static/")) {
    // 内容哈希资源：cache-first
    e.respondWith(
      caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })),
    );
    return;
  }

  if (e.request.mode === "navigate") {
    // 导航：network-first，断网回退缓存
    e.respondWith(
      fetch(e.request)
        .then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; })
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match("/"))),
    );
  }
});
```

- [ ] **Step 4: layout 注册**

`src/app/layout.tsx`：metadata 加 `manifest: "/manifest.webmanifest"`；body 末尾加：

```tsx
<script
  dangerouslySetInnerHTML={{
    __html: `if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js'); }); }`,
  }}
/>
```

（Next 16 内联 script 放 body 尾可行；如 lint 报 react/no-danger 则改用 next/script strategy afterInteractive。）

- [ ] **Step 5: 验证 + Commit**

Run: `npx vitest run`（65 全绿）+ `npm run build`；dev（PORT=3100）curl：`/manifest.webmanifest` 200（JSON 解析正确）、`/sw.js` 200、`/icons/icon-192.png` 200（PNG 头）、登录后首页 HTML 含 `manifest.webmanifest` 链接与 theme-color。SW 注册/安装行为标注"留手机验收"。

```bash
git add scripts public src/app/layout.tsx package.json package-lock.json
git commit -m "feat: PWA（manifest/自绘SW/几何考拉图标生成）"
```

---

### Task 4: 备份——服务器 cron 与本机拉取

**Files:**
- Create: `scripts/server-backup.sh`（部署到服务器并由 cron 调用）、`scripts/pull-backups.sh`（本机）、`deploy/com.koalagrow.pull-backup.plist`（launchd，安装与否 T6 问用户）

**Interfaces:**
- Produces: 服务器每日 03:17 备份 `/var/backups/koalagrow/koala-YYYYMMDD.db.gz`（保留 7 天）；本机 `~/Backups/KoalaGrow/`（保留 30 天）

- [ ] **Step 1: scripts/server-backup.sh（在服务器上运行）**

```bash
#!/usr/bin/env bash
# KoalaGrow 每日备份：一致性快照 + gzip + 保留 7 天。由 crontab 03:17 调用。
set -euo pipefail
DB="/opt/koalagrow/data/koala.db"
DIR="/var/backups/koalagrow"
STAMP="$(date +%F)"
mkdir -p "$DIR"
sqlite3 "$DB" ".backup '$DIR/koala-$STAMP.db'"
gzip -f "$DIR/koala-$STAMP.db"
find "$DIR" -name "koala-*.db.gz" -mtime +7 -delete
echo "backup ok: $DIR/koala-$STAMP.db.gz"
```

`chmod +x`；crontab 行（deploy.sh 幂等安装，见 T5）：
`17 3 * * * /opt/koalagrow/scripts/server-backup.sh >> /var/log/koalagrow-backup.log 2>&1`

- [ ] **Step 2: scripts/pull-backups.sh（本机）**

```bash
#!/usr/bin/env bash
# 拉取服务器备份到本机并保留 30 天。手动跑或由 launchd 每日调用。
set -euo pipefail
REMOTE="root@<服务器IP>"
DEST="$HOME/Backups/KoalaGrow"
mkdir -p "$DEST"
rsync -az "$REMOTE:/var/backups/koalagrow/" "$DEST/"
find "$DEST" -name "koala-*.db.gz" -mtime +30 -delete
echo "pulled to $DEST:"; ls -t "$DEST" | head -5
```

- [ ] **Step 3: deploy/com.koalagrow.pull-backup.plist**

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.koalagrow.pull-backup</string>
  <key>ProgramArguments</key><array>
    <string>/Users/huangxindi/ai/KoalaGrow/scripts/pull-backups.sh</string>
  </array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>40</integer></dict>
  <key>StandardOutPath</key><string>/tmp/koalagrow-pull.log</string>
  <key>StandardErrorPath</key><string>/tmp/koalagrow-pull.err</string>
</dict></plist>
```

（安装命令写进 runbook，T6 视用户确认执行。）

- [ ] **Step 4: 本地演练保留清理逻辑**

```bash
TMP=$(mktemp -d)
for i in $(seq 1 40); do touch -d "$((i+5)) days ago" "$TMP/koala-2026-$(printf %02d $((i%12+1)))-01.db.gz"; done
find "$TMP" -name "koala-*.db.gz" -mtime +30 -delete
ls "$TMP" | wc -l   # 预期 25（40-15，只留 30 天内 25 个）
rm -rf "$TMP"
```

结果写报告（验证 find 表达式行为与本机 find 版本兼容）。

- [ ] **Step 5: Commit**

```bash
git add scripts deploy/com.koalagrow.pull-backup.plist
git commit -m "feat: 备份体系（服务器7天cron/本机30天拉取/launchd清单）"
```

---

### Task 5: 部署工件——deploy.sh、nginx.conf、生产环境模板、runbook

**Files:**
- Create: `deploy/deploy.sh`、`deploy/nginx.conf`、`deploy/README.md`、`deploy/.env.production.example`
- Modify: `.gitignore`（`.env.production`）

**Interfaces:**
- Produces: `./deploy/deploy.sh` 一键部署（幂等）；`deploy/README.md` runbook

- [ ] **Step 1: deploy/.env.production.example**

```
# 生产环境模板：cp 后填真实值（.env.production 已 gitignore）
# 生成：node scripts/hash-password.mjs "你的生产密码"（输出已含 @next/env 的 \$ 转义，勿手改）
APP_PASSWORD_HASH=
SESSION_SECRET=
KOALA_DB_PATH=/opt/koalagrow/data/koala.db
```

`.gitignore` 追加 `.env.production`。

- [ ] **Step 2: deploy/nginx.conf（Next 全代理，无静态根）**

```nginx
# KoalaGrow — nginx 站点配置（certbot 标准证书路径）
server {
    listen 80;
    listen [::]:80;
    server_name <域名>;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name <域名>;

    ssl_certificate     /etc/letsencrypt/live/<域名>/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/<域名>/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # 内容哈希静态资源：长缓存
    location /_next/static/ {
        proxy_pass http://127.0.0.1:3200;
        expires 30d;
        add_header Cache-Control "public, immutable" always;
    }

    # SW 与 manifest 每次校验（防旧壳）
    location = /sw.js { proxy_pass http://127.0.0.1:3200; add_header Cache-Control "no-cache, must-revalidate" always; }
    location = /manifest.webmanifest { proxy_pass http://127.0.0.1:3200; add_header Cache-Control "no-cache, must-revalidate" always; }

    location / {
        proxy_pass http://127.0.0.1:3200;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 30s;
    }
}
```

- [ ] **Step 3: deploy/deploy.sh（核心，幂等）**

```bash
#!/usr/bin/env bash
# KoalaGrow 部署：rsync 源码 → 服务器构建 → pm2 3200 → nginx 站点 → 备份 cron
# 前置：完成 deploy/README.md 的一次性设置（DNS/certbot/.env.production）。
set -euo pipefail

REMOTE="root@<服务器IP>"
REMOTE_ROOT="/opt/koalagrow"
PORT=3200
APP="koalagrow"

echo "==> [1/5] 校验本地前置..."
test -f deploy/.env.production || { echo "缺少 deploy/.env.production（见 README）"; exit 1; }

echo "==> [2/5] 同步源码到 ${REMOTE}:${REMOTE_ROOT}..."
ssh "$REMOTE" "mkdir -p ${REMOTE_ROOT}/data"
# --delete 清旧源码，但绝不碰远端 data/、.env、node_modules、.next（排除项同时受删除保护）
rsync -az --delete \
  --exclude='node_modules' --exclude='.next' --exclude='data' --exclude='.env' \
  --exclude='.git' --exclude='.worktrees' --exclude='.superpowers' --exclude='.env*' \
  ./src ./public ./drizzle ./scripts ./package.json ./package-lock.json \
  ./next.config.ts ./tsconfig.json ./vitest.config.mts ./deploy \
  "${REMOTE}:${REMOTE_ROOT}/"

echo "==> [3/5] 生产环境变量..."
scp deploy/.env.production "${REMOTE}:${REMOTE_ROOT}/.env"

echo "==> [4/5] 远端构建 + pm2 重启..."
ssh "$REMOTE" bash -s <<EOF
set -euo pipefail
cd ${REMOTE_ROOT}
npm install
npm run build
# 时区口径与端口固化进 pm2 环境
if pm2 describe ${APP} >/dev/null 2>&1; then
  TZ=Asia/Shanghai pm2 restart ${APP} --update-env
else
  TZ=Asia/Shanghai pm2 start node_modules/next/dist/bin/next --name ${APP} -- start -p ${PORT}
fi
pm2 save
EOF

echo "==> [5/5] nginx 站点 + 备份 cron（不动其他应用配置）..."
ssh "$REMOTE" bash -s <<EOF
set -euo pipefail
cp ${REMOTE_ROOT}/deploy/nginx.conf /etc/nginx/sites-available/koalagrow
ln -sf /etc/nginx/sites-available/koalagrow /etc/nginx/sites-enabled/koalagrow
nginx -t   # 校验失败即中止，不会 reload 影响在线站点
systemctl reload nginx

chmod +x ${REMOTE_ROOT}/scripts/server-backup.sh
CRONLINE='17 3 * * * /opt/koalagrow/scripts/server-backup.sh >> /var/log/koalagrow-backup.log 2>&1'
( crontab -l 2>/dev/null | grep -v 'server-backup.sh'; echo "\$CRONLINE" ) | crontab -
EOF

echo "部署完成：https://<域名>/"
```

（`chmod +x deploy/deploy.sh`。注意 heredoc 内 `\$CRONLINE` 转义。）

- [ ] **Step 4: deploy/README.md（runbook，仿 BetterWe）**

章节：0 前置（免密 ssh/DNS A 记录 koalagrow→<服务器IP>）；1 一次性设置（certbot 先签证书：`certbot certonly --nginx -d <域名>`——不依赖我们的 conf；生成 `.env.production`：`node scripts/hash-password.mjs "生产密码" >> deploy/.env.production` 再补 SESSION_SECRET=`openssl rand -hex 32` 与 KOALA_DB_PATH）；2 日常部署 `./deploy/deploy.sh`；3 验证清单（域名 307→登录、/manifest 200、手机加主屏、`pm2 status` 两应用 online、betterwe 域名仍 200）；4 运维表（pm2 logs/restart koalagrow、备份恢复：停 pm2→替换 data/koala.db→start、证书 `certbot renew --dry-run`、本机拉备份 `scripts/pull-backups.sh` / launchd 安装命令）；5 注意事项（绝不手改 sites-enabled 其他文件；服务器其他应用共存约定：独立端口/pm2 名/站点文件）。

- [ ] **Step 5: 本地验证 + Commit**

`bash -n deploy/deploy.sh && bash -n scripts/server-backup.sh && bash -n scripts/pull-backups.sh`（语法检查）；`npx vitest run` 65 绿；`npm run build`。

```bash
git add deploy .gitignore
git commit -m "feat: 部署工件（deploy.sh/nginx.conf/生产env模板/runbook）"
```

---

### Task 6: 实际部署（控制器会话逐步执行，用户配合；不派子 agent）

**前置确认（控制器向用户收集）：** 域名/生产密码策略/数据迁移/launchd 四项已定。

- [ ] **Step 1: 服务器探测（只读命令）**

```bash
ssh root@<服务器IP> 'node -v; npm -v; pm2 -v; pm2 list; ss -tlnp | grep -E ":3200|:3000"; ls /etc/nginx/sites-enabled/; date; timedatectl | grep "Time zone"; which sqlite3 || echo NO_SQLITE3'
```

记录：Node ≥20？3200 空闲？现有站点清单（确认零接触范围）？时区 CST？缺 sqlite3 则 `apt install -y sqlite3`（只装包，不影响应用）。

- [ ] **Step 2: 用户加 DNS A 记录** → `dig +short <域名>` 确认解析到 <服务器IP>

- [ ] **Step 3: 签证书**（certonly，不改任何现有站点）：`ssh root@... 'certbot certonly --nginx -d <域名>'`（--nginx 认证器临时借用 80；若报错改 `--standalone` 前需短暂占用 80——与用户确认低峰执行）

- [ ] **Step 4: 生成生产 .env.production**（本地）：随机密码 `openssl rand -base64 12` → `node scripts/hash-password.mjs "<密码>" >> deploy/.env.production` + `echo "SESSION_SECRET=$(openssl rand -hex 32)" >> deploy/.env.production` + `echo "KOALA_DB_PATH=/opt/koalagrow/data/koala.db" >> deploy/.env.production`。明文密码一次性告知用户（不入库不入对话记录之外的地方）

- [ ] **Step 5: 首次部署**：`./deploy/deploy.sh`（输出逐段核对：rsync 排除生效、远端 build 成功、pm2 koalagrow online、nginx -t 通过）

- [ ] **Step 6: 线上验收**
  - `curl -sI https://<域名>/` → 307 到 /login；登录 POST 200 + Set-Cookie
  - `/manifest.webmanifest`、`/sw.js`、`/icons/icon-192.png` 200
  - `ssh root@... 'pm2 list'`：koalagrow 与既有应用均 online；`curl -sI https://<共存应用域名>/` 仍 200（共存回归）
  - 用户手机：Safari/Chrome 打开域名 → 登录 → 添加到主屏幕 → PWA 打开试计时
  - （如确认迁移）本地数据上传：先备份远端空库，再 `rsync data/koala.db* root@...:/opt/koalagrow/data/` + `pm2 restart koalagrow`

- [ ] **Step 7: 本机自动备份安装（用户确认后）**：

```bash
cp deploy/com.koalagrow.pull-backup.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.koalagrow.pull-backup.plist
launchctl start com.koalagrow.pull-backup   # 立即拉一次
ls -t ~/Backups/KoalaGrow | head -3
```

- [ ] **Step 8: 记录**：探测输出、证书路径、验收结果、生产密码交付方式，写入部署记录（追加到 deploy/README.md 的"部署日志"小节，敏感值除外）

---

### Task 7: 收尾——README 与全量回归

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README 更新**：新增"部署与运维"小节（指向 deploy/README.md：日常 `./deploy/deploy.sh`、备份位置与恢复、手机 PWA 安装）；"阶段说明"行改为 `全部三阶段已交付。`

- [ ] **Step 2: 全量回归**：`npx vitest run`（65 全绿）+ `npm run build` + `npx eslint . 2>&1 | tail -2` 0/0

- [ ] **Step 3: Commit**：`docs: README 上线章节与三阶段交付说明`

---

## 计划自检记录（writing-plans Self-Review）

- **Spec 覆盖**：§8 备份（7+30 天）→T4+T5 cron/T6 安装；§9 部署（systemd→按 BetterWe 惯例改 pm2，用户指示"类似做"）→T5/T6；PWA→T3；§11 阶段 3 行全对应；质量尾巴（最终审查 triage 清单）→T1/T2 全覆盖（错误处理/弹窗/事务/a11y/bundle/LIKE/测试补充）
- **类型一致性**：`heatmap-levels.ts` re-export 保持旧导入方兼容；`like.ts` 同；deploy.sh 的 REMOTE_ROOT 与 server-backup.sh DB 路径、nginx proxy_pass 端口 3200、pm2 名 koalagrow 全部对齐
- **占位符**：无 TBD；T6 为受控执行步骤（含具体命令），非占位
- **硬约束落实**：只新增 sites-available/koalagrow；nginx -t 先行；rsync 排除保护远端数据；不动系统 Node；pm2 独立应用


