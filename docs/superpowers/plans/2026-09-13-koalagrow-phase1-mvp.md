# KoalaGrow 阶段 1 MVP 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付可在本地完整记录学习的 MVP：登录、任务/子任务/资源 CRUD、学习事件与 memo、学习池列表、任务详情页、基础首页。

**Architecture:** Next.js 全栈单体（App Router）。页面初始加载由 Server Components 直读 SQLite；交互操作走 Route Handlers REST API（thin handler → service 层）。service 层与认证库为纯逻辑，用 Vitest 做 TDD；UI 用 build + 手动验收。

**Tech Stack:** Next.js (App Router, TypeScript) + Tailwind CSS + better-sqlite3 + Drizzle ORM + zod + bcryptjs + jose + date-fns + lucide-react（阶段 1 不引图表库）。

**Spec:** `docs/superpowers/specs/2026-09-13-koalagrow-design.md`

## Global Constraints

- Node ≥ 20 LTS；包管理用 npm
- 所有源码 TypeScript strict；路径别名 `@/*` → `src/*`
- 时间戳一律 ISO 8601 字符串（text 列）；日期一律 `YYYY-MM-DD`
- 敏感项（APP_PASSWORD_HASH、SESSION_SECRET）只在 `.env.local`，不进 git
- 界面文案全部中文
- 除 `/login` 与静态资源外所有路由必须登录后访问（middleware）
- 乐观并发：PATCH 任务必须携带客户端所见 `updatedAt`，不匹配返回 409
- 累计学习天数 = 学习事件覆盖的不同日期数，实时统计，不落库
- 测试命令：`npx vitest run`；构建命令：`npm run build`
- 阶段 1 不做：计时器、热力图、一键复制、问题汇总页、memo 时间线页、全局搜索、PWA、备份部署（阶段 2/3）
- git 提交信息格式：`feat|fix|chore|docs: 中文描述`

## 文件结构总览

```
src/
├── middleware.ts                     # 登录拦截
├── next.config.ts                    # serverExternalPackages: better-sqlite3
├── app/
│   ├── layout.tsx                    # 根布局（html/body，中文）
│   ├── globals.css
│   ├── login/page.tsx                # 登录页
│   ├── (app)/
│   │   ├── layout.tsx                # 带 TopBar 的应用布局
│   │   ├── page.tsx                  # 首页控制台（基础版）
│   │   └── tasks/
│   │       ├── page.tsx              # 学习池列表
│   │       └── [id]/page.tsx         # 任务详情
│   └── api/
│       ├── auth/login/route.ts
│       ├── auth/logout/route.ts
│       ├── tasks/route.ts            # GET 列表 / POST 新建
│       ├── tasks/[id]/route.ts       # GET 详情 / PATCH / DELETE
│       ├── tasks/[id]/subtasks/route.ts   # POST 新建
│       ├── subtasks/[id]/route.ts         # PATCH / DELETE
│       ├── tasks/[id]/resources/route.ts  # POST 新建
│       ├── resources/[id]/route.ts        # PATCH / DELETE
│       ├── tasks/[id]/events/route.ts     # POST 新建（快速 memo 走这里）
│       └── events/[id]/route.ts            # PATCH / DELETE
├── components/
│   ├── TopBar.tsx  LogoutButton.tsx
│   ├── QuickMemo.tsx  NewTaskButton.tsx  TaskCard.tsx
│   ├── TaskBasicInfo.tsx  NotesEditor.tsx  QuestionsEditor.tsx
│   ├── SubtaskList.tsx  ResourceList.tsx  EventTimeline.tsx
├── db/
│   ├── schema.ts                     # 4 张表（阶段1无 timers 表）
│   └── index.ts                      # createDb(path) 工厂 + getDb() 单例
└── lib/
    ├── auth.ts                       # 密码校验、JWT 签发/验证、限速
    ├── errors.ts                     # NotFoundError/ConflictError/apiError
    ├── validation.ts                 # zod schemas
    ├── client.ts                     # 前端 fetch 封装
    └── services/
        ├── tasks.ts  subtasks.ts  resources.ts  events.ts  stats.ts
scripts/
└── hash-password.mjs                 # 生成 .env.local 两项配置
tests/
├── db.test.ts  auth.test.ts  login-route.test.ts
├── services-tasks.test.ts  services-subtasks-resources.test.ts
├── services-events.test.ts  services-stats.test.ts
drizzle/                              # drizzle-kit 生成的迁移
data/koala.db                         # 运行库文件（git 忽略）
```

---

### Task 1: 脚手架与工具链

**Files:**
- Create: Next.js 标准脚手架全部文件（在临时目录生成后并入本仓库）
- Create: `vitest.config.ts`、`scripts/hash-password.mjs`
- Modify: `package.json`（scripts）、`.gitignore`、`next.config.ts`

**Interfaces:**
- Produces: 可构建的 Next.js 项目；`@/*` 别名；`npx vitest run` 可跑；依赖：better-sqlite3 drizzle-orm drizzle-kit zod bcryptjs jose date-fns lucide-react（dev: @types/better-sqlite3）

- [ ] **Step 1: 确认 Node 版本 ≥ 20**

Run: `node -v`
Expected: v20.x 或更高。低则先升级 Node。

- [ ] **Step 2: 生成脚手架并入仓库**

仓库已有 docs/ 等文件，create-next-app 不能直接在非空目录运行，先在临时目录生成再合并：

```bash
cd /Users/huangxindi/ai/KoalaGrow
npx create-next-app@latest /tmp/koala-scaffold --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
rsync -a /tmp/koala-scaffold/ ./ --exclude node_modules
npm install
```

rsync 会保留已有文件（`.git`、`docs/`、RTF 草稿）。若 rsync 提示覆盖 README.md 等冲突，保留仓库已有文件（`--ignore-existing` 可选）。

- [ ] **Step 3: 安装依赖**

```bash
npm i better-sqlite3 drizzle-orm zod bcryptjs jose date-fns lucide-react
npm i -D drizzle-kit vitest @types/better-sqlite3
```

- [ ] **Step 4: 配置 next.config.ts（native 模块外置）**

`next.config.ts` 全文替换为：

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
```

- [ ] **Step 5: 写 vitest.config.ts**

```ts
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { environment: "node" },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
```

- [ ] **Step 6: 写 scripts/hash-password.mjs**

```js
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const pwd = process.argv[2];
if (!pwd) {
  console.error("用法: node scripts/hash-password.mjs <密码>");
  process.exit(1);
}
console.log("APP_PASSWORD_HASH=" + (await bcrypt.hash(pwd, 10)));
console.log("SESSION_SECRET=" + crypto.randomBytes(32).toString("hex"));
```

- [ ] **Step 7: .gitignore 追加与 .env.local 生成**

`.gitignore` 末尾追加（next 脚手架已含 .env*，确认存在）：

```
data/
```

生成本地开发环境配置（开发密码固定为 koala-dev-123，README 会说明上线前必须更换）：

```bash
node scripts/hash-password.mjs koala-dev-123 > .env.local
```

- [ ] **Step 8: 验证构建**

Run: `npm run build`
Expected: 构建成功，无类型错误。

Run: `npx vitest run --passWithNoTests`
Expected: No test files found，退出码 0。

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "chore: Next.js 脚手架与工具链（vitest/drizzle/better-sqlite3）"
```

---

### Task 2: 数据库 schema 与 DB 层

**Files:**
- Create: `src/db/schema.ts`、`src/db/index.ts`、`drizzle.config.ts`、`tests/db.test.ts`
- Create: `drizzle/`（drizzle-kit 生成）

**Interfaces:**
- Produces:
  - `type Db = BetterSQLite3Database<typeof schema>`（from `@/db`）
  - `createDb(path: string): Db`（临时库 + 自动迁移，测试用）
  - `getDb(): Db`（单例，读 `process.env.KOALA_DB_PATH ?? "data/koala.db"`）
  - 表对象 `tasks` / `subtasks` / `resources` / `learningEvents`，行类型 `Task` / `Subtask` / `Resource` / `LearningEvent`

- [ ] **Step 1: 写失败测试 tests/db.test.ts**

```ts
import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { tasks, subtasks } from "@/db/schema";
import { eq } from "drizzle-orm";

function freshDb(): Db {
  // 每次全新临时库，自动跑迁移
  return createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
}

describe("db", () => {
  it("建库并写入/读出任务，默认值正确", () => {
    const db = freshDb();
    const now = new Date().toISOString();
    const [row] = db
      .insert(tasks)
      .values({ title: "MySQL InnoDB", createdAt: now, updatedAt: now })
      .returning();
    expect(row.id).toBeGreaterThan(0);
    expect(row.title).toBe("MySQL InnoDB");
    expect(row.status).toBe("inbox");
    expect(row.progress).toBe(0);
    expect(JSON.parse(row.tags)).toEqual([]);
  });

  it("外键级联：删任务连带删子任务", () => {
    const db = freshDb();
    const now = new Date().toISOString();
    const [t] = db.insert(tasks).values({ title: "t", createdAt: now, updatedAt: now }).returning();
    db.insert(subtasks).values({ taskId: t.id, title: "s1" });
    db.delete(tasks).where(eq(tasks.id, t.id));
    const left = db.select().from(subtasks).where(eq(subtasks.taskId, t.id));
    expect(left).toHaveLength(0);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/db.test.ts`
Expected: FAIL，`Cannot find module '@/db'`。

- [ ] **Step 3: 写 src/db/schema.ts**

```ts
import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category").notNull().default(""),
  tags: text("tags").notNull().default("[]"), // JSON string[]
  status: text("status").notNull().default("inbox"), // inbox|planned|in_progress|completed|paused
  progress: integer("progress").notNull().default(0), // 0-100
  notes: text("notes").notNull().default(""),
  questions: text("questions").notNull().default(""),
  createdAt: text("created_at").notNull(), // ISO 8601
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  updatedAt: text("updated_at").notNull(),
});

export const subtasks = sqliteTable("subtasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  done: integer("done").notNull().default(0), // 0/1
  notes: text("notes").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const resources = sqliteTable("resources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  note: text("note").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const learningEvents = sqliteTable(
  "learning_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    taskId: integer("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    eventDate: text("event_date").notNull(), // YYYY-MM-DD
    durationMin: integer("duration_min"), // 可空：纯 memo 打卡
    memo: text("memo"),
    source: text("source").notNull().default("manual"), // manual|timer(阶段2)
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("idx_events_task_date").on(t.taskId, t.eventDate),
    index("idx_events_date").on(t.eventDate),
  ],
);

export type Task = typeof tasks.$inferSelect;
export type Subtask = typeof subtasks.$inferSelect;
export type Resource = typeof resources.$inferSelect;
export type LearningEvent = typeof learningEvents.$inferSelect;
```

- [ ] **Step 4: 生成迁移**

```bash
npx drizzle-kit generate
```

Expected: `drizzle/` 下生成 0000_*.sql，含 4 张表与 2 个索引。同时创建 `drizzle.config.ts`：

```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.KOALA_DB_PATH ?? "data/koala.db" },
});
```

- [ ] **Step 5: 写 src/db/index.ts**

```ts
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

export function createDb(filePath: string): Db {
  const sqlite = new Database(filePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: "drizzle" });
  return db;
}

let _db: Db | undefined;

/** 应用运行库单例；测试请用 createDb(临时路径) */
export function getDb(): Db {
  if (!_db) {
    const p = process.env.KOALA_DB_PATH ?? "data/koala.db";
    fs.mkdirSync(path.dirname(p), { recursive: true });
    _db = createDb(p);
  }
  return _db;
}
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx vitest run tests/db.test.ts`
Expected: 2 passed。

- [ ] **Step 7: Commit**

```bash
git add src/db drizzle drizzle.config.ts tests/db.test.ts
git commit -m "feat: 数据库 schema 与 DB 层（4 张表 + WAL + 迁移）"
```

---

### Task 3: 认证库

**Files:**
- Create: `src/lib/auth.ts`、`tests/auth.test.ts`

**Interfaces:**
- Produces（后续任务依赖的精确签名）:
  - `verifyPassword(plain: string, hash: string): Promise<boolean>`
  - `signSession(secret: string): Promise<string>`（JWT，30 天过期）
  - `verifySession(token: string, secret: string): Promise<boolean>`
  - `sessionCookieName = "koala_session"`、`sessionCookieMaxAge = 60*60*24*30`
  - `class LoginRateLimiter { isBlocked(ip, now?): boolean; recordFail(ip, now?): void; reset(ip): void }`（15 分钟窗口最多 5 次失败）

- [ ] **Step 1: 写失败测试 tests/auth.test.ts**

```ts
import { describe, it, expect } from "vitest";
import bcrypt from "bcryptjs";
import {
  verifyPassword,
  signSession,
  verifySession,
  LoginRateLimiter,
} from "@/lib/auth";

const SECRET = "test-secret-test-secret-test-secret-1234";

describe("verifyPassword", () => {
  it("正确/错误密码", async () => {
    const hash = bcrypt.hashSync("right-password", 4);
    expect(await verifyPassword("right-password", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });
});

describe("session JWT", () => {
  it("签发后可验证通过", async () => {
    const token = await signSession(SECRET);
    expect(await verifySession(token, SECRET)).toBe(true);
  });
  it("篡改的 token 验证失败", async () => {
    const token = await signSession(SECRET);
    expect(await verifySession(token + "x", SECRET)).toBe(false);
  });
  it("换密钥验证失败", async () => {
    const token = await signSession(SECRET);
    expect(await verifySession(token, "another-secret-another-secret-1234")).toBe(false);
  });
});

describe("LoginRateLimiter", () => {
  it("窗口内 5 次失败后被封锁", () => {
    const limiter = new LoginRateLimiter();
    const ip = "1.2.3.4";
    for (let i = 0; i < 5; i++) {
      expect(limiter.isBlocked(ip)).toBe(false);
      limiter.recordFail(ip);
    }
    expect(limiter.isBlocked(ip)).toBe(true);
  });
  it("成功登录后 reset 解除封锁", () => {
    const limiter = new LoginRateLimiter();
    const ip = "5.6.7.8";
    for (let i = 0; i < 5; i++) limiter.recordFail(ip);
    limiter.reset(ip);
    expect(limiter.isBlocked(ip)).toBe(false);
  });
  it("窗口外的旧失败不计入", () => {
    const limiter = new LoginRateLimiter();
    const ip = "9.9.9.9";
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) limiter.recordFail(ip, t0);
    // 16 分钟后（窗口 15 分钟）
    expect(limiter.isBlocked(ip, t0 + 16 * 60_000)).toBe(false);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/auth.test.ts`
Expected: FAIL，`Cannot find module '@/lib/auth'`。

- [ ] **Step 3: 写 src/lib/auth.ts**

```ts
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";

export const sessionCookieName = "koala_session";
export const sessionCookieMaxAge = 60 * 60 * 24 * 30; // 30 天（秒）

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function signSession(secret: string): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({ sub: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key);
}

export async function verifySession(token: string, secret: string): Promise<boolean> {
  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

/** 登录失败限速：每 IP 在窗口期内最多 maxFails 次失败 */
export class LoginRateLimiter {
  private fails = new Map<string, number[]>();

  constructor(private windowMs = 15 * 60_000, private maxFails = 5) {}

  private window(ip: string, now: number): number[] {
    const w = (this.fails.get(ip) ?? []).filter((t) => now - t < this.windowMs);
    this.fails.set(ip, w);
    return w;
  }

  isBlocked(ip: string, now = Date.now()): boolean {
    return this.window(ip, now).length >= this.maxFails;
  }

  recordFail(ip: string, now = Date.now()): void {
    this.window(ip, now).push(now);
  }

  reset(ip: string): void {
    this.fails.delete(ip);
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/auth.test.ts`
Expected: 8 passed。

- [ ] **Step 5: Commit**

```bash
git add src/lib/auth.ts tests/auth.test.ts
git commit -m "feat: 认证库（bcrypt 校验、JWT 会话、登录限速）"
```

---

### Task 4: 登录/登出 API + middleware + 登录页

**Files:**
- Create: `src/app/api/auth/login/route.ts`、`src/app/api/auth/logout/route.ts`、`src/middleware.ts`、`src/app/login/page.tsx`、`tests/login-route.test.ts`
- Modify: `src/app/layout.tsx`（中文 lang + 标题）

**Interfaces:**
- Consumes: Task 3 的 `verifyPassword/signSession/sessionCookieName/sessionCookieMaxAge/LoginRateLimiter`
- Produces: `POST /api/auth/login {password}` → 200+Set-Cookie / 401 / 429；`DELETE /api/auth/logout` → 清 cookie；未登录访问任何页面 307 跳 `/login`

注意：middleware **不要** import `@/lib/auth`（它引 bcryptjs，edge 运行时不稳），cookie 名在此文件重复定义一份常量。

- [ ] **Step 1: 写失败测试 tests/login-route.test.ts**

```ts
import { describe, it, expect, beforeAll } from "vitest";
import bcrypt from "bcryptjs";
import { POST } from "@/app/api/auth/login/route";

beforeAll(() => {
  process.env.APP_PASSWORD_HASH = bcrypt.hashSync("right-password", 4);
  process.env.SESSION_SECRET = "unit-test-secret-unit-test-secret-32";
});

function req(password: string, ip = "9.9.9.9") {
  return new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ password }),
  }) as unknown as Parameters<typeof POST>[0];
}

describe("POST /api/auth/login", () => {
  it("正确密码返回 200 并设置会话 cookie", async () => {
    const res = await POST(req("right-password", "1.1.1.1"));
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().some((c) => c.startsWith("koala_session="))).toBe(true);
  });

  it("错误密码返回 401", async () => {
    const res = await POST(req("wrong-password", "2.2.2.2"));
    expect(res.status).toBe(401);
  });

  it("参数缺失返回 400", async () => {
    const res = await POST(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "3.3.3.3" },
        body: JSON.stringify({}),
      }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/login-route.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/app/api/auth/login/route.ts**

```ts
import { NextRequest, NextResponse } from "next/server";
import {
  verifyPassword,
  signSession,
  sessionCookieName,
  sessionCookieMaxAge,
  LoginRateLimiter,
} from "@/lib/auth";

const limiter = new LoginRateLimiter();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limiter.isBlocked(ip)) {
    return NextResponse.json({ error: "尝试次数过多，请 15 分钟后再试" }, { status: 429 });
  }

  const hash = process.env.APP_PASSWORD_HASH;
  const secret = process.env.SESSION_SECRET;
  const body = await req.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : null;

  if (!hash || !secret || !password || !(await verifyPassword(password, hash))) {
    limiter.recordFail(ip);
    return NextResponse.json({ error: "密码错误" }, { status: 401 });
  }

  limiter.reset(ip);
  const token = await signSession(secret);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    maxAge: sessionCookieMaxAge,
    path: "/",
  });
  return res;
}
```

同时写 `src/app/api/auth/logout/route.ts`：

```ts
import { NextResponse } from "next/server";
import { sessionCookieName } from "@/lib/auth";

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookieName, "", { httpOnly: true, maxAge: 0, path: "/" });
  return res;
}
```

- [ ] **Step 4: 写 src/middleware.ts**

```ts
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

// 与 @/lib/auth 的 sessionCookieName 保持一致（middleware 不引 bcryptjs）
const SESSION_COOKIE = "koala_session";

async function isValid(token: string | undefined, secret: string): Promise<boolean> {
  if (!token || !secret) return false;
  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  if (req.nextUrl.pathname === "/login") return NextResponse.next();
  if (await isValid(req.cookies.get(SESSION_COOKIE)?.value, process.env.SESSION_SECRET ?? "")) {
    return NextResponse.next();
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
```

- [ ] **Step 5: 写 src/app/login/page.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "登录失败");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-sm">
        <h1 className="text-center text-2xl font-bold">🐨 KoalaGrow</h1>
        <p className="text-center text-sm text-gray-500">个人学习记录</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="密码"
          autoFocus
          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-gray-500 focus:outline-none"
        />
        {error && <p className="text-center text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading || !password}
          className="w-full rounded-lg bg-gray-900 py-2 text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {loading ? "登录中…" : "进入"}
        </button>
      </form>
    </main>
  );
}
```

修改 `src/app/layout.tsx`：`<html lang="zh-CN">`，metadata title 改 `KoalaGrow`。

- [ ] **Step 6: 跑测试与构建**

Run: `npx vitest run`（全部）
Expected: db 2 + auth 8 + login 3 全部 passed。

Run: `npm run build`
Expected: 构建成功。

- [ ] **Step 7: 手动验收（dev 服务器）**

```bash
npm run dev
```

- 访问 `http://localhost:3000/` → 跳转 `/login`
- 输错密码 → 显示"密码错误"；连错 5 次 → "尝试次数过多"（换 IP 头才会重置，本地重启 dev 即重置）
- 输入 `koala-dev-123` → 进入首页（首页此时可以是脚手架默认页，阶段 1 Task 14 才做）
- 开发服务器日志无 middleware 报错

- [ ] **Step 8: Commit**

```bash
git add src/app/api src/middleware.ts src/app/login src/app/layout.tsx tests/login-route.test.ts
git commit -m "feat: 登录/登出 API、全局登录拦截与登录页"
```

---

### Task 5: 任务域——校验、错误处理、服务与 REST API

**Files:**
- Create: `src/lib/errors.ts`、`src/lib/validation.ts`、`src/lib/services/tasks.ts`、`tests/services-tasks.test.ts`、`src/app/api/tasks/route.ts`、`src/app/api/tasks/[id]/route.ts`

**Interfaces:**
- Consumes: Task 2 的 `Db/getDb/createDb`、schema 类型
- Produces:
  - `class NotFoundError extends Error`、`class ConflictError extends Error`、`apiError(e: unknown): { body: { error: string }; status: number }`（来自 `@/lib/errors`）
  - `TASK_STATUSES`、`createTaskSchema`、`updateTaskSchema`（来自 `@/lib/validation`）
  - `type TaskWithStats = Task & { days: number; totalMinutes: number; lastEventDate: string | null }`
  - `listTasks(db, { status?, category?, tag? }): TaskWithStats[]`
  - `getTaskDetail(db, id): { task: Task; subtasks: Subtask[]; resources: Resource[]; events: LearningEvent[]; days: number }`（无则抛 NotFoundError）
  - `createTask(db, input: { title; category?; tags?; status? }): Task`
  - `updateTask(db, id, patch & { updatedAt: string }): Task`（updatedAt 不匹配抛 ConflictError；status 变化维护 startedAt/completedAt）
  - `deleteTask(db, id): void`
  - REST：`GET/POST /api/tasks`、`GET/PATCH/DELETE /api/tasks/:id`

- [ ] **Step 1: 写失败测试 tests/services-tasks.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import {
  createTask,
  updateTask,
  listTasks,
  getTaskDetail,
  deleteTask,
} from "@/lib/services/tasks";
import { learningEvents } from "@/db/schema";
import { NotFoundError, ConflictError } from "@/lib/errors";

let db: Db;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
});

describe("createTask", () => {
  it("默认值：status=inbox、tags=[]、progress=0", () => {
    const t = createTask(db, { title: "MySQL InnoDB" });
    expect(t.status).toBe("inbox");
    expect(JSON.parse(t.tags)).toEqual([]);
    expect(t.progress).toBe(0);
    expect(t.createdAt).toBe(t.updatedAt);
  });
});

describe("updateTask", () => {
  it("乐观锁：updatedAt 过期抛 ConflictError", () => {
    const t = createTask(db, { title: "t" });
    updateTask(db, t.id, { progress: 10, updatedAt: t.updatedAt });
    expect(() =>
      updateTask(db, t.id, { progress: 20, updatedAt: t.updatedAt }),
    ).toThrow(ConflictError);
  });

  it("首次进入 in_progress 写 startedAt；completed 写 completedAt；离开 completed 清空", () => {
    const t = createTask(db, { title: "t" });
    const t2 = updateTask(db, t.id, { status: "in_progress", updatedAt: t.updatedAt });
    expect(t2.startedAt).toBeTruthy();
    const t3 = updateTask(db, t2.id, { status: "completed", updatedAt: t2.updatedAt });
    expect(t3.completedAt).toBeTruthy();
    const t4 = updateTask(db, t3.id, { status: "paused", updatedAt: t3.updatedAt });
    expect(t4.completedAt).toBeNull();
    // 再次 in_progress 不覆盖首次 startedAt
    const t5 = updateTask(db, t4.id, { status: "in_progress", updatedAt: t4.updatedAt });
    expect(t5.startedAt).toBe(t2.startedAt);
  });

  it("任务不存在抛 NotFoundError", () => {
    expect(() =>
      updateTask(db, 999, { progress: 1, updatedAt: new Date().toISOString() }),
    ).toThrow(NotFoundError);
  });
});

describe("listTasks", () => {
  it("按 status/tag 过滤并带统计", () => {
    const a = createTask(db, { title: "a", tags: ["mysql", "db"] });
    const b = createTask(db, { title: "b", status: "in_progress" });
    const now = new Date().toISOString();
    db.insert(learningEvents).values([
      { taskId: a.id, eventDate: "2026-09-01", durationMin: 45, memo: "Buffer Pool", createdAt: now },
      { taskId: a.id, eventDate: "2026-09-03", durationMin: 30, memo: "LRU", createdAt: now },
      { taskId: b.id, eventDate: "2026-09-03", durationMin: null, memo: "打卡", createdAt: now },
    ]);

    const all = listTasks(db);
    const sa = all.find((t) => t.id === a.id)!;
    expect(sa.days).toBe(2);
    expect(sa.totalMinutes).toBe(75);
    expect(sa.lastEventDate).toBe("2026-09-03");

    expect(listTasks(db, { status: "in_progress" }).map((t) => t.title)).toEqual(["b"]);
    expect(listTasks(db, { tag: "db" }).map((t) => t.title)).toEqual(["a"]);
  });
});

describe("getTaskDetail / deleteTask", () => {
  it("聚合返回与级联删除", () => {
    const t = createTask(db, { title: "a" });
    db.insert(learningEvents).values([
      { taskId: t.id, eventDate: "2026-09-01", durationMin: 10, createdAt: new Date().toISOString() },
      { taskId: t.id, eventDate: "2026-09-02", durationMin: 20, createdAt: new Date().toISOString() },
    ]);
    const d = getTaskDetail(db, t.id);
    expect(d.days).toBe(2);
    expect(d.events).toHaveLength(2);

    deleteTask(db, t.id);
    expect(() => getTaskDetail(db, t.id)).toThrow(NotFoundError);
    expect(listTasks(db)).toHaveLength(0);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-tasks.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/lib/errors.ts**

```ts
import { ZodError } from "zod";

export class NotFoundError extends Error {
  constructor(msg = "资源不存在") {
    super(msg);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends Error {
  constructor(msg = "数据已被其他端修改，请刷新后重试") {
    super(msg);
    this.name = "ConflictError";
  }
}

/** route handler 统一错误出口 */
export function apiError(e: unknown): { body: { error: string }; status: number } {
  if (e instanceof NotFoundError) return { body: { error: e.message }, status: 404 };
  if (e instanceof ConflictError) return { body: { error: e.message }, status: 409 };
  if (e instanceof ZodError) {
    return { body: { error: e.issues[0]?.message ?? "参数错误" }, status: 400 };
  }
  console.error(e);
  return { body: { error: "服务器内部错误" }, status: 500 };
}
```

- [ ] **Step 4: 写 src/lib/validation.ts**

```ts
import { z } from "zod";

export const TASK_STATUSES = ["inbox", "planned", "in_progress", "completed", "paused"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
  category: z.string().trim().max(50).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional().default([]),
  status: z.enum(TASK_STATUSES).optional().default("inbox"),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200).optional(),
  category: z.string().trim().max(50).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  notes: z.string().max(100_000).optional(),
  questions: z.string().max(50_000).optional(),
  updatedAt: z.string().min(1, "缺少 updatedAt"), // 乐观锁
});
```

- [ ] **Step 5: 写 src/lib/services/tasks.ts**

```ts
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  tasks,
  subtasks,
  resources,
  learningEvents,
  type Task,
  type Subtask,
  type Resource,
  type LearningEvent,
} from "@/db/schema";
import { NotFoundError, ConflictError } from "@/lib/errors";

export type TaskWithStats = Task & {
  days: number;
  totalMinutes: number;
  lastEventDate: string | null;
};

export function listTasks(
  db: Db,
  filters: { status?: string; category?: string; tag?: string } = {},
): TaskWithStats[] {
  const conds = [];
  if (filters.status) conds.push(eq(tasks.status, filters.status));
  if (filters.category) conds.push(eq(tasks.category, filters.category));
  if (filters.tag) conds.push(sql`${tasks.tags} LIKE ${'%"' + filters.tag + '"%'}`);

  const rows = db
    .select()
    .from(tasks)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(tasks.updatedAt));

  const stats = db
    .select({
      taskId: learningEvents.taskId,
      days: sql<number>`count(distinct ${learningEvents.eventDate})`,
      totalMinutes: sql<number>`coalesce(sum(${learningEvents.durationMin}), 0)`,
      lastEventDate: sql<string | null>`max(${learningEvents.eventDate})`,
    })
    .from(learningEvents)
    .groupBy(learningEvents.taskId);
  const byTask = new Map(stats.map((s) => [s.taskId, s]));

  return rows.map((r) => {
    const s = byTask.get(r.id);
    return {
      ...r,
      days: Number(s?.days ?? 0),
      totalMinutes: Number(s?.totalMinutes ?? 0),
      lastEventDate: s?.lastEventDate ?? null,
    };
  });
}

export function getTaskDetail(
  db: Db,
  id: number,
): { task: Task; subtasks: Subtask[]; resources: Resource[]; events: LearningEvent[]; days: number } {
  const [task] = db.select().from(tasks).where(eq(tasks.id, id));
  if (!task) throw new NotFoundError("任务不存在");
  const subs = db.select().from(subtasks).where(eq(subtasks.taskId, id)).orderBy(subtasks.sortOrder, subtasks.id);
  const res = db.select().from(resources).where(eq(resources.taskId, id)).orderBy(resources.sortOrder, resources.id);
  const evts = db
    .select()
    .from(learningEvents)
    .where(eq(learningEvents.taskId, id))
    .orderBy(desc(learningEvents.eventDate), desc(learningEvents.id));
  const days = new Set(evts.map((e) => e.eventDate)).size;
  return { task, subtasks: subs, resources: res, events: evts, days };
}

export function createTask(db: Db, input: { title: string; category?: string; tags?: string[]; status?: string }): Task {
  const now = new Date().toISOString();
  const [row] = db
    .insert(tasks)
    .values({
      title: input.title,
      category: input.category ?? "",
      tags: JSON.stringify(input.tags ?? []),
      status: input.status ?? "inbox",
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return row;
}

export function updateTask(
  db: Db,
  id: number,
  patch: {
    title?: string;
    category?: string;
    tags?: string[];
    status?: string;
    progress?: number;
    notes?: string;
    questions?: string;
    updatedAt: string;
  },
): Task {
  const [existing] = db.select().from(tasks).where(eq(tasks.id, id));
  if (!existing) throw new NotFoundError("任务不存在");
  if (existing.updatedAt !== patch.updatedAt) throw new ConflictError();

  const now = new Date().toISOString();
  const values: Partial<Task> = { updatedAt: now };
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.category !== undefined) values.category = patch.category;
  if (patch.tags !== undefined) values.tags = JSON.stringify(patch.tags);
  if (patch.progress !== undefined) values.progress = patch.progress;
  if (patch.notes !== undefined) values.notes = patch.notes;
  if (patch.questions !== undefined) values.questions = patch.questions;

  if (patch.status !== undefined && patch.status !== existing.status) {
    values.status = patch.status;
    if (patch.status === "in_progress" && !existing.startedAt) values.startedAt = now;
    if (patch.status === "completed") values.completedAt = now;
    else values.completedAt = null;
  }

  const [row] = db.update(tasks).set(values).where(eq(tasks.id, id)).returning();
  return row;
}

export function deleteTask(db: Db, id: number): void {
  const [row] = db.delete(tasks).where(eq(tasks.id, id)).returning();
  if (!row) throw new NotFoundError("任务不存在");
}
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx vitest run tests/services-tasks.test.ts`
Expected: 6 passed。

- [ ] **Step 7: 写 REST handlers**

`src/app/api/tasks/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { listTasks, createTask } from "@/lib/services/tasks";
import { createTaskSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    listTasks(getDb(), {
      status: sp.get("status") ?? undefined,
      category: sp.get("category") ?? undefined,
      tag: sp.get("tag") ?? undefined,
    }),
  );
}

export async function POST(req: NextRequest) {
  try {
    const input = createTaskSchema.parse(await req.json());
    return NextResponse.json(createTask(getDb(), input), { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/tasks/[id]/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { getTaskDetail, updateTask, deleteTask } from "@/lib/services/tasks";
import { updateTaskSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json(getTaskDetail(getDb(), Number(id)));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = updateTaskSchema.parse(await req.json());
    return NextResponse.json(updateTask(getDb(), Number(id), input));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    deleteTask(getDb(), Number(id));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

- [ ] **Step 8: 验证与 Commit**

Run: `npx vitest run && npm run build`
Expected: 全部测试通过、构建成功。

```bash
git add src/lib src/app/api/tasks tests/services-tasks.test.ts
git commit -m "feat: 任务域服务与 REST API（CRUD/筛选/统计/乐观锁）"
```

---

### Task 6: 子任务与资源域

**Files:**
- Create: `src/lib/services/subtasks.ts`、`src/lib/services/resources.ts`、`tests/services-subtasks-resources.test.ts`、`src/app/api/tasks/[id]/subtasks/route.ts`、`src/app/api/subtasks/[id]/route.ts`、`src/app/api/tasks/[id]/resources/route.ts`、`src/app/api/resources/[id]/route.ts`
- Modify: `src/lib/validation.ts`（追加 schema）

**Interfaces:**
- Consumes: `Db/getDb`、`NotFoundError/apiError`
- Produces:
  - `createSubtask(db, taskId, { title }): Subtask`（sortOrder 追加到末尾；task 不存在抛 NotFoundError）
  - `updateSubtask(db, id, { title?, done?, notes? }): Subtask`
  - `deleteSubtask(db, id): void`
  - `createResource(db, taskId, { title, url, note? }): Resource`
  - `updateResource(db, id, { title?, url?, note? }): Resource`
  - `deleteResource(db, id): void`
  - zod：`subtaskCreateSchema/subtaskUpdateSchema/resourceCreateSchema/resourceUpdateSchema`
  - REST：`POST /api/tasks/:id/subtasks`、`PATCH|DELETE /api/subtasks/:id`、`POST /api/tasks/:id/resources`、`PATCH|DELETE /api/resources/:id`

- [ ] **Step 1: 写失败测试 tests/services-subtasks-resources.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createSubtask, updateSubtask, deleteSubtask } from "@/lib/services/subtasks";
import { createResource, updateResource, deleteResource } from "@/lib/services/resources";
import { NotFoundError } from "@/lib/errors";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "t" }).id;
});

describe("subtasks", () => {
  it("创建带自增排序、更新勾选与笔记、删除", () => {
    const s1 = createSubtask(db, taskId, { title: "s1" });
    const s2 = createSubtask(db, taskId, { title: "s2" });
    expect(s2.sortOrder).toBe(s1.sortOrder + 1);
    expect(s1.done).toBe(0);

    const done = updateSubtask(db, s1.id, { done: true, notes: "卡在 LRU" });
    expect(done.done).toBe(1);
    expect(done.notes).toBe("卡在 LRU");

    deleteSubtask(db, s2.id);
    expect(() => updateSubtask(db, s2.id, { title: "x" })).toThrow(NotFoundError);
  });

  it("任务不存在时创建抛 NotFoundError", () => {
    expect(() => createSubtask(db, 999, { title: "x" })).toThrow(NotFoundError);
  });
});

describe("resources", () => {
  it("创建/更新/删除", () => {
    const r = createResource(db, taskId, { title: "官方文档", url: "https://dev.mysql.com", note: "章节14" });
    expect(r.sortOrder).toBe(0);
    const r2 = updateResource(db, r.id, { note: "改看章节15" });
    expect(r2.note).toBe("改看章节15");
    deleteResource(db, r.id);
    expect(() => updateResource(db, r.id, { title: "x" })).toThrow(NotFoundError);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-subtasks-resources.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: validation.ts 追加 schema**

在 `src/lib/validation.ts` 末尾追加：

```ts
export const subtaskCreateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
});

export const subtaskUpdateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200).optional(),
  done: z.boolean().optional(),
  notes: z.string().max(50_000).optional(),
});

export const resourceCreateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
  url: z.string().trim().min(1, "URL 不能为空").max(2000),
  note: z.string().max(1000).optional().default(""),
});

export const resourceUpdateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200).optional(),
  url: z.string().trim().min(1, "URL 不能为空").max(2000).optional(),
  note: z.string().max(1000).optional(),
});
```

（不用 z.string().url()——用户可能存非标 URL，只查非空。）

- [ ] **Step 4: 写 src/lib/services/subtasks.ts**

```ts
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, subtasks, type Subtask } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

export function createSubtask(db: Db, taskId: number, input: { title: string }): Subtask {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new NotFoundError("任务不存在");
  const [{ next }] = db
    .select({ next: sql<number>`coalesce(max(${subtasks.sortOrder}), -1) + 1` })
    .from(subtasks)
    .where(eq(subtasks.taskId, taskId));
  const [row] = db
    .insert(subtasks)
    .values({ taskId, title: input.title, sortOrder: Number(next) })
    .returning();
  return row;
}

export function updateSubtask(
  db: Db,
  id: number,
  patch: { title?: string; done?: boolean; notes?: string },
): Subtask {
  const values: Partial<Subtask> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.done !== undefined) values.done = patch.done ? 1 : 0;
  if (patch.notes !== undefined) values.notes = patch.notes;
  const [row] = db.update(subtasks).set(values).where(eq(subtasks.id, id)).returning();
  if (!row) throw new NotFoundError("子任务不存在");
  return row;
}

export function deleteSubtask(db: Db, id: number): void {
  const [row] = db.delete(subtasks).where(eq(subtasks.id, id)).returning();
  if (!row) throw new NotFoundError("子任务不存在");
}
```

- [ ] **Step 5: 写 src/lib/services/resources.ts**

```ts
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, resources, type Resource } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

export function createResource(
  db: Db,
  taskId: number,
  input: { title: string; url: string; note?: string },
): Resource {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new NotFoundError("任务不存在");
  const [{ next }] = db
    .select({ next: sql<number>`coalesce(max(${resources.sortOrder}), -1) + 1` })
    .from(resources)
    .where(eq(resources.taskId, taskId));
  const [row] = db
    .insert(resources)
    .values({ taskId, title: input.title, url: input.url, note: input.note ?? "", sortOrder: Number(next) })
    .returning();
  return row;
}

export function updateResource(
  db: Db,
  id: number,
  patch: { title?: string; url?: string; note?: string },
): Resource {
  const values: Partial<Resource> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.url !== undefined) values.url = patch.url;
  if (patch.note !== undefined) values.note = patch.note;
  const [row] = db.update(resources).set(values).where(eq(resources.id, id)).returning();
  if (!row) throw new NotFoundError("资源不存在");
  return row;
}

export function deleteResource(db: Db, id: number): void {
  const [row] = db.delete(resources).where(eq(resources.id, id)).returning();
  if (!row) throw new NotFoundError("资源不存在");
}
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx vitest run tests/services-subtasks-resources.test.ts`
Expected: 3 passed。

- [ ] **Step 7: 写 4 个 REST handlers**

`src/app/api/tasks/[id]/subtasks/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { createSubtask } from "@/lib/services/subtasks";
import { subtaskCreateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const input = subtaskCreateSchema.parse(await req.json());
    return NextResponse.json(createSubtask(getDb(), Number(id), input), { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/subtasks/[id]/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { updateSubtask, deleteSubtask } from "@/lib/services/subtasks";
import { subtaskUpdateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = subtaskUpdateSchema.parse(await req.json());
    return NextResponse.json(updateSubtask(getDb(), Number(id), input));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    deleteSubtask(getDb(), Number(id));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/tasks/[id]/resources/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { createResource } from "@/lib/services/resources";
import { resourceCreateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const input = resourceCreateSchema.parse(await req.json());
    return NextResponse.json(createResource(getDb(), Number(id), input), { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/resources/[id]/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { updateResource, deleteResource } from "@/lib/services/resources";
import { resourceUpdateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = resourceUpdateSchema.parse(await req.json());
    return NextResponse.json(updateResource(getDb(), Number(id), input));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    deleteResource(getDb(), Number(id));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

- [ ] **Step 8: 验证与 Commit**

Run: `npx vitest run && npm run build`
Expected: 全部通过。

```bash
git add src/lib src/app/api tests/services-subtasks-resources.test.ts
git commit -m "feat: 子任务与资源域服务及 REST API"
```

---

### Task 7: 学习事件域

**Files:**
- Create: `src/lib/services/events.ts`、`tests/services-events.test.ts`、`src/app/api/tasks/[id]/events/route.ts`、`src/app/api/events/[id]/route.ts`
- Modify: `src/lib/validation.ts`（追加 schema）

**Interfaces:**
- Consumes: `Db/getDb`、`NotFoundError/apiError`
- Produces:
  - `createEvent(db, taskId, { eventDate, durationMin?, memo? }): LearningEvent`（task 不存在抛 NotFoundError；durationMin 传 null/undefined 均存 null）
  - `updateEvent(db, id, { eventDate?, durationMin?, memo? }): LearningEvent`
  - `deleteEvent(db, id): void`
  - zod：`eventCreateSchema/eventUpdateSchema`
  - REST：`POST /api/tasks/:id/events`、`PATCH|DELETE /api/events/:id`（快速 memo 也走此 API）

- [ ] **Step 1: 写失败测试 tests/services-events.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask, getTaskDetail } from "@/lib/services/tasks";
import { createEvent, updateEvent, deleteEvent } from "@/lib/services/events";
import { NotFoundError } from "@/lib/errors";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "MySQL InnoDB" }).id;
});

describe("learning events", () => {
  it("创建带时长与 memo 的事件", () => {
    const e = createEvent(db, taskId, { eventDate: "2026-09-01", durationMin: 45, memo: "看了 Buffer Pool" });
    expect(e.durationMin).toBe(45);
    expect(e.source).toBe("manual");
  });

  it("纯 memo（无时长）合法，同日多条合法", () => {
    createEvent(db, taskId, { eventDate: "2026-09-03", memo: "打卡" });
    createEvent(db, taskId, { eventDate: "2026-09-03", durationMin: 30, memo: "LRU" });
    const d = getTaskDetail(db, taskId);
    expect(d.events).toHaveLength(2);
    // days 只算不同日期
    expect(d.days).toBe(1);
  });

  it("更新与删除", () => {
    const e = createEvent(db, taskId, { eventDate: "2026-09-01", durationMin: 45 });
    const e2 = updateEvent(db, e.id, { durationMin: 60, memo: "补记" });
    expect(e2.durationMin).toBe(60);
    deleteEvent(db, e.id);
    expect(() => updateEvent(db, e.id, { memo: "x" })).toThrow(NotFoundError);
  });

  it("任务不存在抛 NotFoundError", () => {
    expect(() => createEvent(db, 999, { eventDate: "2026-09-01" })).toThrow(NotFoundError);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-events.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: validation.ts 追加 schema**

```ts
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const eventCreateSchema = z.object({
  eventDate: z.string().regex(DATE_RE, "日期格式应为 YYYY-MM-DD"),
  durationMin: z.number().int().min(0, "时长不能为负").max(24 * 60).nullable().optional(),
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
});

export const eventUpdateSchema = z.object({
  eventDate: z.string().regex(DATE_RE, "日期格式应为 YYYY-MM-DD").optional(),
  durationMin: z.number().int().min(0, "时长不能为负").max(24 * 60).nullable().optional(),
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
});
```

- [ ] **Step 4: 写 src/lib/services/events.ts**

```ts
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, learningEvents, type LearningEvent } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

export function createEvent(
  db: Db,
  taskId: number,
  input: { eventDate: string; durationMin?: number | null; memo?: string | null },
): LearningEvent {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new NotFoundError("任务不存在");
  const [row] = db
    .insert(learningEvents)
    .values({
      taskId,
      eventDate: input.eventDate,
      durationMin: input.durationMin ?? null,
      memo: input.memo ?? null,
      source: "manual",
      createdAt: new Date().toISOString(),
    })
    .returning();
  return row;
}

export function updateEvent(
  db: Db,
  id: number,
  patch: { eventDate?: string; durationMin?: number | null; memo?: string | null },
): LearningEvent {
  const values: Partial<LearningEvent> = {};
  if (patch.eventDate !== undefined) values.eventDate = patch.eventDate;
  if (patch.durationMin !== undefined) values.durationMin = patch.durationMin ?? null;
  if (patch.memo !== undefined) values.memo = patch.memo ?? null;
  const [row] = db.update(learningEvents).set(values).where(eq(learningEvents.id, id)).returning();
  if (!row) throw new NotFoundError("学习事件不存在");
  return row;
}

export function deleteEvent(db: Db, id: number): void {
  const [row] = db.delete(learningEvents).where(eq(learningEvents.id, id)).returning();
  if (!row) throw new NotFoundError("学习事件不存在");
}
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx vitest run tests/services-events.test.ts`
Expected: 4 passed。

- [ ] **Step 6: 写 REST handlers**

`src/app/api/tasks/[id]/events/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { createEvent } from "@/lib/services/events";
import { eventCreateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const input = eventCreateSchema.parse(await req.json());
    return NextResponse.json(createEvent(getDb(), Number(id), input), { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/events/[id]/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { updateEvent, deleteEvent } from "@/lib/services/events";
import { eventUpdateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = eventUpdateSchema.parse(await req.json());
    return NextResponse.json(updateEvent(getDb(), Number(id), input));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    deleteEvent(getDb(), Number(id));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

- [ ] **Step 7: 验证与 Commit**

Run: `npx vitest run && npm run build`
Expected: 全部通过。

```bash
git add src/lib src/app/api tests/services-events.test.ts
git commit -m "feat: 学习事件域服务及 REST API（memo/时长/补录）"
```

---

### Task 8: 统计服务

**Files:**
- Create: `src/lib/services/stats.ts`、`tests/services-stats.test.ts`

**Interfaces:**
- Consumes: `Db`、schema
- Produces:
  - `todayStats(db, today): { minutes: number; events: (LearningEvent & { taskTitle: string })[] }`
  - `poolCounts(db): Record<"inbox" | "planned" | "in_progress" | "completed" | "paused", number>`
  - `continueLearning(db, limit = 3): TaskWithStats[]`（仅 in_progress，按最近学习日期倒序，无事件的按 updatedAt）

- [ ] **Step 1: 写失败测试 tests/services-stats.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createEvent } from "@/lib/services/events";
import { todayStats, poolCounts, continueLearning } from "@/lib/services/stats";

let db: Db;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
});

describe("todayStats", () => {
  it("汇总当天分钟数并列出事件（含任务名）", () => {
    const a = createTask(db, { title: "MySQL" });
    const b = createTask(db, { title: "Vue" });
    createEvent(db, a.id, { eventDate: "2026-09-12", durationMin: 45, memo: "Buffer Pool" });
    createEvent(db, b.id, { eventDate: "2026-09-12", memo: "纯打卡" });
    createEvent(db, a.id, { eventDate: "2026-09-11", durationMin: 99 });
    const s = todayStats(db, "2026-09-12");
    expect(s.minutes).toBe(45);
    expect(s.events).toHaveLength(2);
    expect(s.events.every((e) => typeof e.taskTitle === "string")).toBe(true);
  });
});

describe("poolCounts", () => {
  it("各状态计数，未出现的状态为 0", () => {
    createTask(db, { title: "a" });
    createTask(db, { title: "b" });
    createTask(db, { title: "c", status: "completed" });
    const p = poolCounts(db);
    expect(p.inbox).toBe(2);
    expect(p.completed).toBe(1);
    expect(p.paused).toBe(0);
  });
});

describe("continueLearning", () => {
  it("只取 in_progress，按最近学习日期倒序", () => {
    const a = createTask(db, { title: "a", status: "in_progress" });
    const b = createTask(db, { title: "b", status: "in_progress" });
    createTask(db, { title: "c", status: "inbox" }); // 不该出现
    createEvent(db, a.id, { eventDate: "2026-09-10" });
    createEvent(db, b.id, { eventDate: "2026-09-12" });
    const list = continueLearning(db, 2);
    expect(list.map((t) => t.title)).toEqual(["b", "a"]);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-stats.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/lib/services/stats.ts**

```ts
import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, learningEvents, type LearningEvent } from "@/db/schema";
import { TASK_STATUSES, type TaskStatus } from "@/lib/validation";
import { listTasks, type TaskWithStats } from "@/lib/services/tasks";

export function todayStats(
  db: Db,
  today: string,
): { minutes: number; events: (LearningEvent & { taskTitle: string })[] } {
  const events = db
    .select({ event: learningEvents, taskTitle: tasks.title })
    .from(learningEvents)
    .innerJoin(tasks, eq(learningEvents.taskId, tasks.id))
    .where(eq(learningEvents.eventDate, today))
    .orderBy(desc(learningEvents.id))
    .map((r) => ({ ...r.event, taskTitle: r.taskTitle }));
  const minutes = events.reduce((s, e) => s + (e.durationMin ?? 0), 0);
  return { minutes, events };
}

export function poolCounts(db: Db): Record<TaskStatus, number> {
  const counts = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as Record<TaskStatus, number>;
  const rows = db
    .select({ status: tasks.status, n: sql<number>`count(*)` })
    .from(tasks)
    .groupBy(tasks.status);
  for (const r of rows) counts[r.status as TaskStatus] = Number(r.n);
  return counts;
}

export function continueLearning(db: Db, limit = 3): TaskWithStats[] {
  return listTasks(db, { status: "in_progress" })
    .sort((a, b) => (b.lastEventDate ?? b.updatedAt).localeCompare(a.lastEventDate ?? a.updatedAt))
    .slice(0, limit);
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/services-stats.test.ts`
Expected: 3 passed。

- [ ] **Step 5: Commit**

```bash
git add src/lib/services/stats.ts tests/services-stats.test.ts
git commit -m "feat: 统计服务（今日汇总/学习池计数/继续学习）"
```

---

### Task 9: 学习池页面与新建任务

**Files:**
- Create: `src/app/(app)/layout.tsx`、`src/components/TopBar.tsx`、`src/components/LogoutButton.tsx`、`src/components/NewTaskButton.tsx`、`src/components/TaskCard.tsx`、`src/lib/client.ts`
- Create: `src/app/(app)/tasks/page.tsx`
- 删除脚手架自带的 `src/app/page.tsx`（首页移入 `(app)`，Task 13 再写）

**Interfaces:**
- Consumes: `listTasks`、`poolCounts`、`apiError` 等已有服务
- Produces:
  - `api(path: string, init?: RequestInit): Promise<unknown>`（`@/lib/client`，客户端统一 fetch，非 2xx 抛 Error(message)）
  - `/tasks` 页面：状态筛选 tab（含计数）、任务卡片网格、新建任务弹层
  - `(app)` 路由组：带 TopBar 的布局

- [ ] **Step 1: 写 src/lib/client.ts**

```ts
export async function api(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(d.error ?? `请求失败 (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}
```

- [ ] **Step 2: 写布局与导航**

`src/components/LogoutButton.tsx`：

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  return (
    <button
      className="text-sm text-gray-500 hover:text-gray-900"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        await fetch("/api/auth/logout", { method: "DELETE" });
        router.push("/login");
        router.refresh();
      }}
    >
      {loading ? "退出中…" : "退出"}
    </button>
  );
}
```

`src/components/TopBar.tsx`：

```tsx
import Link from "next/link";
import LogoutButton from "./LogoutButton";

export default function TopBar() {
  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold">🐨 KoalaGrow</Link>
          <nav className="flex gap-4 text-sm text-gray-600">
            <Link href="/" className="hover:text-gray-900">首页</Link>
            <Link href="/tasks" className="hover:text-gray-900">学习池</Link>
          </nav>
        </div>
        <LogoutButton />
      </div>
    </header>
  );
}
```

`src/app/(app)/layout.tsx`：

```tsx
import TopBar from "@/components/TopBar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <TopBar />
      {children}
    </div>
  );
}
```

- [ ] **Step 3: 写 NewTaskButton.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { TASK_STATUSES } from "@/lib/validation";

const STATUS_LABEL: Record<string, string> = {
  inbox: "Inbox",
  planned: "Planned",
  in_progress: "In Progress",
  completed: "Completed",
  paused: "Paused",
};

export default function NewTaskButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState<string>("inbox");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setError("");
    try {
      const task = (await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title,
          category: category || undefined,
          tags: tags ? tags.split(/[,，]/).map((s) => s.trim()).filter(Boolean) : undefined,
          status,
        }),
      })) as { id: number };
      setOpen(false);
      setTitle(""); setCategory(""); setTags(""); setStatus("inbox");
      router.push(`/tasks/${task.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700"
      >
        + 新建任务
      </button>
      {open && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/30 px-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">新建学习任务</h2>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="标题，如 MySQL InnoDB" autoFocus
              className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-gray-500 focus:outline-none" />
            <div className="flex gap-3">
              <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="分类（可选）"
                className="w-1/2 rounded-lg border border-gray-300 px-3 py-2 focus:border-gray-500 focus:outline-none" />
              <select value={status} onChange={(e) => setStatus(e.target.value)}
                className="w-1/2 rounded-lg border border-gray-300 px-3 py-2 focus:border-gray-500 focus:outline-none">
                {TASK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="标签，逗号分隔（可选）"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-gray-500 focus:outline-none" />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">取消</button>
              <button onClick={save} disabled={saving || !title.trim()}
                className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50">
                {saving ? "创建中…" : "创建"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
```

- [ ] **Step 4: 写 TaskCard.tsx**

```tsx
import Link from "next/link";
import type { TaskWithStats } from "@/lib/services/tasks";

const STATUS_LABEL: Record<string, string> = {
  inbox: "Inbox", planned: "Planned", in_progress: "In Progress",
  completed: "Completed", paused: "Paused",
};

export default function TaskCard({ task }: { task: TaskWithStats }) {
  const tags: string[] = JSON.parse(task.tags);
  return (
    <Link href={`/tasks/${task.id}`} className="block rounded-xl bg-white p-4 shadow-sm hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{task.title}</h3>
        <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
          {STATUS_LABEL[task.status]}
        </span>
      </div>
      {task.category && <p className="mt-1 text-xs text-gray-500">{task.category}</p>}
      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {tags.map((t) => (
            <span key={t} className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700">{t}</span>
          ))}
        </div>
      )}
      <div className="mt-3 h-1.5 rounded-full bg-gray-100">
        <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${task.progress}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-gray-400">
        <span>累计 {task.days} 天 · {task.totalMinutes} 分钟</span>
        <span>{task.lastEventDate ? `最近 ${task.lastEventDate}` : "未开始"}</span>
      </div>
    </Link>
  );
}
```

- [ ] **Step 5: 写 src/app/(app)/tasks/page.tsx**

```tsx
import Link from "next/link";
import { getDb } from "@/db";
import { listTasks } from "@/lib/services/tasks";
import { poolCounts } from "@/lib/services/stats";
import { TASK_STATUSES } from "@/lib/validation";
import NewTaskButton from "@/components/NewTaskButton";
import TaskCard from "@/components/TaskCard";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  inbox: "Inbox", planned: "Planned", in_progress: "In Progress",
  completed: "Completed", paused: "Paused",
};

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const db = getDb();
  const counts = poolCounts(db);
  const active = status && TASK_STATUSES.includes(status as never) ? status : undefined;
  const list = listTasks(db, active ? { status: active } : {});

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">📚 学习池</h1>
        <NewTaskButton />
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/tasks"
          className={`rounded-full px-3 py-1 text-sm ${!active ? "bg-gray-900 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
          全部
        </Link>
        {TASK_STATUSES.map((s) => (
          <Link key={s} href={`/tasks?status=${s}`}
            className={`rounded-full px-3 py-1 text-sm ${active === s ? "bg-gray-900 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
            {STATUS_LABEL[s]} {counts[s]}
          </Link>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="py-16 text-center text-gray-400">这里还没有任务，点右上角新建一个吧</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => <TaskCard key={t.id} task={t} />)}
        </div>
      )}
    </main>
  );
}
```

同时删除脚手架的 `src/app/page.tsx`（避免与 `(app)/page.tsx` 路由冲突；`src/app/favicon.ico` 等资源保留在原地）。注意：删除后到 Task 14 完成前，访问 `/` 是 404，属预期中间状态。

- [ ] **Step 6: 构建与手动验收**

Run: `npm run build`
Expected: 构建成功。

```bash
npm run dev
```

- 登录后顶部有 KoalaGrow / 首页 / 学习池 / 退出
- `/tasks` 显示新建按钮与状态 tab（各计数为 0）
- 新建任务（填标题）→ 跳转到 `/tasks/1`（详情页 Task 10 才实现，此时 404 是预期的，可先只验证创建后回到列表能看到卡片）
- tab 筛选生效；`/tasks?status=planned` 空列表显示占位文案

- [ ] **Step 7: Commit**

```bash
git add src/app src/components src/lib/client.ts
git commit -m "feat: 学习池页面（筛选/卡片/新建任务）与应用布局"
```

---

### Task 10: 任务详情页（一）——壳与基本信息

**Files:**
- Create: `src/app/(app)/tasks/[id]/page.tsx`、`src/components/TaskBasicInfo.tsx`

**Interfaces:**
- Consumes: `getTaskDetail`、`api`
- Produces: 详情页 RSC 壳（后续 Task 11-12 的组件都挂在这个页面）；`TaskBasicInfo({ task, days })` 客户端组件：编辑标题/分类/标签/状态/进度、删除任务

约定：所有带乐观锁的编辑器组件外层加 `key={前缀 + task.updatedAt}`（RSC refresh 后以新 updatedAt 重新挂载，见 Task 5 的 409 语义）。

- [ ] **Step 1: 写 src/app/(app)/tasks/[id]/page.tsx**

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { getTaskDetail } from "@/lib/services/tasks";
import { NotFoundError } from "@/lib/errors";
import TaskBasicInfo from "@/components/TaskBasicInfo";

export const dynamic = "force-dynamic";

export default async function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let detail;
  try {
    detail = getTaskDetail(getDb(), Number(id));
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <Link href="/tasks" className="text-sm text-gray-500 hover:text-gray-900">← 学习池</Link>
      <TaskBasicInfo key={`info-${detail.task.updatedAt}`} task={detail.task} days={detail.days} />
      {/* Task 11-12 在此追加：NotesEditor / QuestionsEditor / SubtaskList / ResourceList / EventTimeline */}
    </main>
  );
}
```

- [ ] **Step 2: 写 src/components/TaskBasicInfo.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { TASK_STATUSES } from "@/lib/validation";
import type { Task } from "@/db/schema";

const STATUS_LABEL: Record<string, string> = {
  inbox: "Inbox", planned: "Planned", in_progress: "In Progress",
  completed: "Completed", paused: "Paused",
};

export default function TaskBasicInfo({ task, days }: { task: Task; days: number }) {
  const router = useRouter();
  const [title, setTitle] = useState(task.title);
  const [category, setCategory] = useState(task.category);
  const [tags, setTags] = useState((JSON.parse(task.tags) as string[]).join(", "));
  const [status, setStatus] = useState(task.status);
  const [progress, setProgress] = useState(task.progress);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function save() {
    setState("saving");
    setError("");
    try {
      await api(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title,
          category,
          tags: tags.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
          status,
          progress,
          updatedAt: task.updatedAt,
        }),
      });
      setState("saved");
      router.refresh();
      setTimeout(() => setState("idle"), 1500);
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  }

  async function remove() {
    if (!confirm(`确定删除「${task.title}」？所有子任务、资源与学习事件会一并删除。`)) return;
    await api(`/api/tasks/${task.id}`, { method: "DELETE" });
    router.push("/tasks");
    router.refresh();
  }

  return (
    <section className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
      <div className="flex gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)}
          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-lg font-semibold focus:border-gray-500 focus:outline-none" />
        <button onClick={remove} title="删除任务"
          className="rounded-lg border border-gray-200 px-3 text-gray-400 hover:border-red-300 hover:text-red-600">🗑</button>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="分类"
          className="w-32 rounded-lg border border-gray-200 px-2 py-1 focus:border-gray-500 focus:outline-none" />
        <select value={status} onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-gray-200 px-2 py-1 focus:border-gray-500 focus:outline-none">
          {TASK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="标签，逗号分隔"
          className="flex-1 rounded-lg border border-gray-200 px-2 py-1 focus:border-gray-500 focus:outline-none" />
      </div>
      <div className="flex items-center gap-3">
        <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))}
          className="flex-1 accent-emerald-600" />
        <span className="w-12 text-right text-sm text-gray-600">{progress}%</span>
      </div>
      <div className="flex items-center justify-between text-xs text-gray-400">
        <span>累计学习 {days} 天</span>
        <span>创建于 {task.createdAt.slice(0, 10)}</span>
      </div>
      {error && <p className="text-sm text-red-600">{error} <button className="underline" onClick={() => router.refresh()}>刷新</button></p>}
      <button onClick={save} disabled={state === "saving"}
        className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50">
        {state === "saving" ? "保存中…" : state === "saved" ? "已保存 ✓" : "保存"}
      </button>
    </section>
  );
}
```

- [ ] **Step 3: 构建 + 手动验收 + Commit**

Run: `npm run build`；`npm run dev` 后：改标题/状态/进度保存后刷新页面数据保持；状态切到 In Progress 后（保存）再查数据库 `started_at` 有值；双开两个标签页改同一任务，后保存者看到"数据已被其他端修改"提示。

```bash
git add "src/app/(app)/tasks/[id]" src/components/TaskBasicInfo.tsx
git commit -m "feat: 任务详情页壳与基本信息编辑"
```

---

### Task 11: 任务详情页（二）——Markdown 笔记与"？"编辑器

**Files:**
- Create: `src/components/NotesEditor.tsx`、`src/components/QuestionsEditor.tsx`
- Modify: `src/app/(app)/tasks/[id]/page.tsx`（挂载两个编辑器）
- 依赖：`npm i react-markdown`

**Interfaces:**
- Consumes: `api`、任务 PATCH 乐观锁
- Produces: `NotesEditor({ taskId, initialNotes, updatedAt })`、`QuestionsEditor({ taskId, initialQuestions, updatedAt })`——textarea 编辑 + 预览切换 + 保存

- [ ] **Step 1: 安装依赖**

```bash
npm i react-markdown
```

- [ ] **Step 2: 写 src/components/NotesEditor.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Markdown from "react-markdown";
import { api } from "@/lib/client";

export default function NotesEditor({
  taskId, field, initialNotes, updatedAt, title, placeholder,
}: {
  taskId: number;
  field: "notes" | "questions";
  initialNotes: string;
  updatedAt: string;
  title: string;
  placeholder: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(initialNotes);
  const [preview, setPreview] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function save() {
    setState("saving");
    setError("");
    try {
      await api(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ [field]: text, updatedAt }),
      });
      setState("saved");
      router.refresh();
      setTimeout(() => setState("idle"), 1500);
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  }

  return (
    <section className="space-y-2 rounded-xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <button onClick={() => setPreview(!preview)} className="text-xs text-gray-500 hover:text-gray-900">
          {preview ? "编辑" : "预览"}
        </button>
      </div>
      {preview ? (
        <div className="min-h-32 prose prose-sm max-w-none text-gray-800">
          {text ? <Markdown>{text}</Markdown> : <p className="text-gray-400">{placeholder}</p>}
        </div>
      ) : (
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} rows={10}
          className="w-full rounded-lg border border-gray-200 p-3 font-mono text-sm focus:border-gray-500 focus:outline-none" />
      )}
      {error && <p className="text-sm text-red-600">{error} <button className="underline" onClick={() => router.refresh()}>刷新</button></p>}
      <button onClick={save} disabled={state === "saving"}
        className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50">
        {state === "saving" ? "保存中…" : state === "saved" ? "已保存 ✓" : "保存"}
      </button>
    </section>
  );
}
```

同一个组件以不同 `field` 挂两次，分别服务大笔记与"？"卡壳区。

- [ ] **Step 3: 详情页挂载**

在 `src/app/(app)/tasks/[id]/page.tsx` 的注释位置追加：

```tsx
<NotesEditor key={`notes-${detail.task.updatedAt}`} taskId={detail.task.id} field="notes"
  initialNotes={detail.task.notes} updatedAt={detail.task.updatedAt}
  title="📝 学习笔记" placeholder="记录学习细节、代码片段、命令、踩坑……（支持 Markdown）" />
<NotesEditor key={`q-${detail.task.updatedAt}`} taskId={detail.task.id} field="questions"
  initialNotes={detail.task.questions} updatedAt={detail.task.updatedAt}
  title="❓ 卡壳与待推进（？）" placeholder="现在卡在哪里？想问 AI 什么？写在这里，首页会汇总" />
```

- [ ] **Step 4: 构建 + 手动验收 + Commit**

Run: `npm run build`；dev 后：笔记输入 Markdown → 预览切换正常渲染 → 保存后重启服务数据仍在；"？"区同样。

```bash
git add src/components/NotesEditor.tsx "src/app/(app)/tasks/[id]/page.tsx" package.json package-lock.json
git commit -m "feat: Markdown 笔记与问号卡壳区编辑器"
```

---

### Task 12: 任务详情页（三）——子任务与资源

**Files:**
- Create: `src/components/SubtaskList.tsx`、`src/components/ResourceList.tsx`
- Modify: `src/app/(app)/tasks/[id]/page.tsx`

**Interfaces:**
- Consumes: `api`、Task 6 的 REST
- Produces: `SubtaskList({ taskId, initial })`（勾选即时保存、可展开写笔记、增删）；`ResourceList({ taskId, initial })`（链接列表，增删改）

- [ ] **Step 1: 写 src/components/SubtaskList.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { Subtask } from "@/db/schema";

export default function SubtaskList({ taskId, initial }: { taskId: number; initial: Subtask[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [title, setTitle] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      const s = (await api(`/api/tasks/${taskId}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: title.trim() }),
      })) as Subtask;
      setItems([...items, s]);
      setTitle("");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(s: Subtask) {
    setItems(items.map((i) => (i.id === s.id ? { ...i, done: s.done ? 0 : 1 } : i)));
    await api(`/api/subtasks/${s.id}`, { method: "PATCH", body: JSON.stringify({ done: !s.done }) });
    router.refresh();
  }

  async function saveNotes(s: Subtask, notes: string) {
    await api(`/api/subtasks/${s.id}`, { method: "PATCH", body: JSON.stringify({ notes }) });
    router.refresh();
  }

  async function remove(s: Subtask) {
    setItems(items.filter((i) => i.id !== s.id));
    await api(`/api/subtasks/${s.id}`, { method: "DELETE" });
    router.refresh();
  }

  const allDone = items.length > 0 && items.every((i) => i.done);

  return (
    <section className="space-y-2 rounded-xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">
        ✅ 子任务
        {allDone && <span className="ml-2 text-xs text-emerald-600">全部完成，可把进度设为 100%</span>}
      </h2>
      <ul className="space-y-1">
        {items.map((s) => (
          <li key={s.id} className="group rounded-lg px-2 py-1.5 hover:bg-gray-50">
            <div className="flex items-center gap-2">
              <input type="checkbox" checked={!!s.done} onChange={() => toggle(s)} className="accent-emerald-600" />
              <span className={`flex-1 text-sm ${s.done ? "text-gray-400 line-through" : ""}`}>{s.title}</span>
              {s.notes && <span className="text-xs text-amber-600" title="有笔记">🖊</span>}
              <button onClick={() => setExpanded(expanded === s.id ? null : s.id)}
                className="text-xs text-gray-400 opacity-0 group-hover:opacity-100">笔记</button>
              <button onClick={() => remove(s)}
                className="text-xs text-gray-400 opacity-0 group-hover:opacity-100 hover:text-red-600">删除</button>
            </div>
            {expanded === s.id && <SubtaskNotes subtask={s} onSave={saveNotes} />}
          </li>
        ))}
      </ul>
      <div className="flex gap-2 pt-1">
        <input value={title} onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="新的子任务，回车添加" className="flex-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:border-gray-500 focus:outline-none" />
        <button onClick={add} disabled={busy || !title.trim()}
          className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50">添加</button>
      </div>
    </section>
  );
}

function SubtaskNotes({ subtask, onSave }: { subtask: Subtask; onSave: (s: Subtask, notes: string) => Promise<void> }) {
  const [notes, setNotes] = useState(subtask.notes);
  const [saved, setSaved] = useState(false);
  return (
    <div className="mt-2 space-y-1 pl-7">
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
        placeholder="这个子任务的笔记…"
        className="w-full rounded-lg border border-gray-200 p-2 font-mono text-xs focus:border-gray-500 focus:outline-none" />
      <button
        onClick={async () => { await onSave(subtask, notes); setSaved(true); setTimeout(() => setSaved(false), 1500); }}
        className="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200">
        {saved ? "已保存 ✓" : "保存笔记"}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: 写 src/components/ResourceList.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { Resource } from "@/db/schema";

export default function ResourceList({ taskId, initial }: { taskId: number; initial: Resource[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState<Resource | null>(null);

  async function add() {
    if (!title.trim() || !url.trim()) return;
    const r = (await api(`/api/tasks/${taskId}/resources`, {
      method: "POST",
      body: JSON.stringify({ title: title.trim(), url: url.trim() }),
    })) as Resource;
    setItems([...items, r]);
    setTitle(""); setUrl("");
    router.refresh();
  }

  async function remove(r: Resource) {
    setItems(items.filter((i) => i.id !== r.id));
    await api(`/api/resources/${r.id}`, { method: "DELETE" });
    router.refresh();
  }

  async function saveEdit() {
    if (!editing) return;
    const r = (await api(`/api/resources/${editing.id}`, {
      method: "PATCH",
      body: JSON.stringify({ title: editing.title, url: editing.url, note: editing.note }),
    })) as Resource;
    setItems(items.map((i) => (i.id === r.id ? r : i)));
    setEditing(null);
    router.refresh();
  }

  return (
    <section className="space-y-2 rounded-xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">🔗 资源链接</h2>
      <ul className="space-y-1">
        {items.map((r) => (
          <li key={r.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-50">
            {editing?.id === r.id ? (
              <div className="flex flex-1 flex-wrap gap-2">
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-40 rounded border border-gray-200 px-2 py-1 text-sm" />
                <input value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                  className="flex-1 rounded border border-gray-200 px-2 py-1 text-sm" />
                <input value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                  placeholder="备注" className="w-32 rounded border border-gray-200 px-2 py-1 text-sm" />
                <button onClick={saveEdit} className="rounded bg-gray-900 px-2 py-1 text-xs text-white">保存</button>
                <button onClick={() => setEditing(null)} className="text-xs text-gray-500">取消</button>
              </div>
            ) : (
              <>
                <a href={r.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-sm text-blue-700 hover:underline">
                  {r.title}
                </a>
                {r.note && <span className="text-xs text-gray-400">{r.note}</span>}
                <button onClick={() => setEditing(r)} className="text-xs text-gray-400 opacity-0 group-hover:opacity-100">编辑</button>
                <button onClick={() => remove(r)} className="text-xs text-gray-400 opacity-0 group-hover:opacity-100 hover:text-red-600">删除</button>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="flex gap-2 pt-1">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="标题"
          className="w-36 rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:border-gray-500 focus:outline-none" />
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…"
          className="flex-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:border-gray-500 focus:outline-none" />
        <button onClick={add} disabled={!title.trim() || !url.trim()}
          className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50">添加</button>
      </div>
    </section>
  );
}
```

- [ ] **Step 3: 详情页挂载**

在 `(app)/tasks/[id]/page.tsx` 追加：

```tsx
<SubtaskList taskId={detail.task.id} initial={detail.subtasks} />
<ResourceList taskId={detail.task.id} initial={detail.resources} />
```

- [ ] **Step 4: 构建 + 手动验收 + Commit**

Run: `npm run build`；dev 后：加子任务、勾选、写笔记、删除；加资源、编辑、删除；刷新页面状态保持。

```bash
git add src/components "src/app/(app)/tasks/[id]/page.tsx"
git commit -m "feat: 子任务清单与资源链接组件"
```

---

### Task 13: 任务详情页（四）——学习事件 timeline

**Files:**
- Create: `src/components/EventTimeline.tsx`
- Modify: `src/app/(app)/tasks/[id]/page.tsx`

**Interfaces:**
- Consumes: `api`、Task 7 的 REST、`type LearningEvent`
- Produces: `EventTimeline({ taskId, initial })`——按日期倒序分组的事件列表 + 顶部补录表单（日期默认今天/分钟/memo）+ 单条删除

- [ ] **Step 1: 写 src/components/EventTimeline.tsx**

```tsx
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { LearningEvent } from "@/db/schema";

export default function EventTimeline({ taskId, initial }: { taskId: number; initial: LearningEvent[] }) {
  const router = useRouter();
  const [events, setEvents] = useState(initial);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [minutes, setMinutes] = useState("");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);

  const byDate = useMemo(() => {
    const m = new Map<string, LearningEvent[]>();
    for (const e of events) {
      const list = m.get(e.eventDate) ?? [];
      list.push(e);
      m.set(e.eventDate, list);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [events]);

  async function add() {
    if (!memo.trim() && !minutes) return; // 至少有时长或 memo
    setBusy(true);
    try {
      const e = (await api(`/api/tasks/${taskId}/events`, {
        method: "POST",
        body: JSON.stringify({
          eventDate: date,
          durationMin: minutes ? Number(minutes) : null,
          memo: memo.trim() || null,
        }),
      })) as LearningEvent;
      setEvents([e, ...events]);
      setMinutes(""); setMemo("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove(e: LearningEvent) {
    setEvents(events.filter((i) => i.id !== e.id));
    await api(`/api/events/${e.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <section className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">📅 学习记录</h2>
      <div className="flex flex-wrap gap-2">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm focus:border-gray-500 focus:outline-none" />
        <input type="number" min={0} placeholder="分钟" value={minutes} onChange={(e) => setMinutes(e.target.value)}
          className="w-20 rounded-lg border border-gray-200 px-2 py-1.5 text-sm focus:border-gray-500 focus:outline-none" />
        <input value={memo} onChange={(e) => setMemo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="学了什么？（memo）" className="flex-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:border-gray-500 focus:outline-none" />
        <button onClick={add} disabled={busy}
          className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50">记一笔</button>
      </div>
      <div className="space-y-4">
        {byDate.map(([d, list]) => (
          <div key={d}>
            <div className="mb-1 text-xs font-medium text-gray-400">
              {d} · 学习 {list.reduce((s, e) => s + (e.durationMin ?? 0), 0)} 分钟
            </div>
            <ul className="space-y-1 border-l-2 border-gray-100 pl-4">
              {list.map((e) => (
                <li key={e.id} className="group flex items-baseline gap-2 text-sm">
                  <span className="w-14 shrink-0 text-gray-500">{e.durationMin != null ? `${e.durationMin}min` : "打卡"}</span>
                  <span className="flex-1 text-gray-800">{e.memo ?? <span className="text-gray-300">（无 memo）</span>}</span>
                  <button onClick={() => remove(e)}
                    className="text-xs text-gray-300 opacity-0 group-hover:opacity-100 hover:text-red-600">删除</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {byDate.length === 0 && <p className="py-4 text-center text-sm text-gray-400">还没有学习记录，记第一笔吧</p>}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: 详情页挂载**

```tsx
<EventTimeline taskId={detail.task.id} initial={detail.events} />
```

- [ ] **Step 3: 构建 + 手动验收 + Commit**

Run: `npm run build`；dev 后：补录今天 45min + memo → 列表出现当日分组；只填 memo 不填分钟 → 显示"打卡"；补录过去日期 → 分组按日期倒序正确；删除单条正常；卡片上"累计 N 天"随之变化。

```bash
git add src/components/EventTimeline.tsx "src/app/(app)/tasks/[id]/page.tsx"
git commit -m "feat: 学习事件 timeline 与补录"
```

---

### Task 14: 首页控制台（基础版）

**Files:**
- Create: `src/app/(app)/page.tsx`、`src/components/QuickMemo.tsx`

**Interfaces:**
- Consumes: `todayStats/poolCounts/continueLearning/listTasks`、`api`
- Produces: 首页：问候语+日期、今日总时长、快速 memo、Continue Learning（3 张卡）、Today's Memos、学习池计数入口

- [ ] **Step 1: 写 src/components/QuickMemo.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export default function QuickMemo({ tasks }: { tasks: { id: number; title: string }[] }) {
  const router = useRouter();
  const [taskId, setTaskId] = useState(tasks[0]?.id ?? 0);
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!taskId || !text.trim()) return;
    setBusy(true);
    try {
      await api(`/api/tasks/${taskId}/events`, {
        method: "POST",
        body: JSON.stringify({
          eventDate: new Date().toISOString().slice(0, 10),
          memo: text.trim(),
          durationMin: minutes ? Number(minutes) : null,
        }),
      });
      setText(""); setMinutes(""); setMsg("已记录 ✓");
      router.refresh();
    } catch (e2) {
      setMsg((e2 as Error).message);
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(""), 2000);
    }
  }

  return (
    <section className="rounded-xl bg-white p-5 shadow-sm">
      <h2 className="mb-3 font-semibold">⚡ 快速 memo</h2>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <select value={taskId} onChange={(e) => setTaskId(Number(e.target.value))}
          className="w-44 rounded-lg border border-gray-200 px-2 py-2 text-sm focus:border-gray-500 focus:outline-none">
          {tasks.length === 0 && <option value={0}>先去学习池建任务</option>}
          {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="今天学了…"
          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none" />
        <input type="number" min={0} placeholder="分钟" value={minutes} onChange={(e) => setMinutes(e.target.value)}
          className="w-20 rounded-lg border border-gray-200 px-2 py-2 text-sm focus:border-gray-500 focus:outline-none" />
        <button type="submit" disabled={busy || !taskId || !text.trim()}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50">
          {busy ? "…" : "记录"}
        </button>
      </form>
      {msg && <p className="mt-2 text-xs text-emerald-600">{msg}</p>}
    </section>
  );
}
```

- [ ] **Step 2: 写 src/app/(app)/page.tsx**

```tsx
import Link from "next/link";
import { format } from "date-fns";
import { zhCN } from "date-fns/locale";
import { getDb } from "@/db";
import { listTasks } from "@/lib/services/tasks";
import { todayStats, poolCounts, continueLearning } from "@/lib/services/stats";
import QuickMemo from "@/components/QuickMemo";

export const dynamic = "force-dynamic";

const POOL: { key: string; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "planned", label: "Planned" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "paused", label: "Paused" },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return "夜深了";
  if (h < 12) return "早上好";
  if (h < 18) return "下午好";
  return "晚上好";
}

export default function HomePage() {
  const db = getDb();
  const today = format(new Date(), "yyyy-MM-dd");
  const stats = todayStats(db, today);
  const pool = poolCounts(db);
  const continuing = continueLearning(db, 3);
  const activeTasks = listTasks(db)
    .filter((t) => t.status !== "completed")
    .map((t) => ({ id: t.id, title: t.title }));

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <section className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">{greeting()}</h1>
        <span className="text-gray-500">{format(new Date(), "M月d日 EEEE", { locale: zhCN })}</span>
      </section>

      <section className="rounded-xl bg-white p-8 text-center shadow-sm">
        <div className="text-5xl font-bold text-gray-900">
          {stats.minutes}
          <span className="ml-1 text-lg font-normal text-gray-400">min</span>
        </div>
        <div className="mt-1 text-sm text-gray-500">今日学习</div>
      </section>

      <QuickMemo tasks={activeTasks} />

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">🔥 继续学习</h2>
        {continuing.length === 0 ? (
          <p className="text-sm text-gray-400">没有进行中的任务，去学习池开始一个吧</p>
        ) : (
          <ul className="space-y-2">
            {continuing.map((t) => (
              <li key={t.id}>
                <Link href={`/tasks/${t.id}`} className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-gray-50">
                  <span className="font-medium">{t.title}</span>
                  <span className="text-xs text-gray-400">
                    {t.lastEventDate ? `最近 ${t.lastEventDate}` : "还没学过"} · 累计 {t.days} 天
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">🗒 今日 Memo</h2>
        {stats.events.filter((e) => e.memo).length === 0 ? (
          <p className="text-sm text-gray-400">今天还没有 memo</p>
        ) : (
          <ul className="space-y-2">
            {stats.events.filter((e) => e.memo).map((e) => (
              <li key={e.id} className="flex gap-2 text-sm">
                <span className="w-20 shrink-0 text-gray-400">{e.taskTitle}</span>
                <span className="flex-1 text-gray-800">{e.memo}</span>
                {e.durationMin != null && <span className="text-xs text-gray-400">{e.durationMin}min</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">📚 学习池</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {POOL.map((p) => (
            <Link key={p.key} href={`/tasks?status=${p.key}`}
              className="rounded-lg border border-gray-100 p-3 text-center hover:border-gray-300">
              <div className="text-xl font-bold">{pool[p.key as keyof typeof pool]}</div>
              <div className="mt-0.5 text-xs text-gray-500">{p.label}</div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
```

- [ ] **Step 3: 构建 + 手动验收 + Commit**

Run: `npm run build`；dev 后：快速 memo 选任务记一条 + 30 分钟 → 今日总时长变 30、今日 Memo 区出现该条、任务累计天数 +1；学习池计数正确可点。

```bash
git add "src/app/(app)/page.tsx" src/components/QuickMemo.tsx
git commit -m "feat: 首页控制台基础版（今日时长/快速memo/继续学习/池计数）"
```

---

### Task 15: 收尾——README 与阶段验收

**Files:**
- Create: `README.md`（覆盖脚手架版本）
- Create: `data/.gitkeep`（可选，确保目录说明）

**Interfaces:**
- Consumes: 全部
- Produces: 可交接的仓库（README 含环境准备、启动、测试、上线前改密码提醒）

- [ ] **Step 1: 写 README.md**

````markdown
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
````

- [ ] **Step 2: 全量回归**

Run: `npx vitest run && npm run build`
Expected: 全部测试通过、构建成功。

- [ ] **Step 3: 手动验收清单（对照 spec §11 阶段 1）**

```bash
npm run dev
```

逐项确认：

1. 未登录访问任意页 → 跳 `/login`；错误密码提示；正确密码进入
2. 新建任务（标题/分类/标签/状态）→ 列表出现卡片
3. 任务详情：改标题/状态(In Progress)/进度 → 保存后 `started_at` 写入、卡片进度条变化
4. 子任务：添加 3 条、勾选 1 条、给 1 条写笔记 → 全部勾选后出现"可设 100%"提示（不自动改）
5. 资源：添加/编辑备注/删除
6. 笔记与"？"：写 Markdown → 预览渲染 → 保存持久
7. 学习事件：补录今天 45min+memo、纯 memo 打卡、补录上周日期 → 分组倒序、天数/分钟统计正确
8. 首页：快速 memo 记录后今日时长/memo 列表即时更新；学习池计数正确
9. 乐观锁：双标签页同任务先后保存 → 后者报"数据已被其他端修改"，点刷新恢复
10. 删除任务 → 级联删除子任务/资源/事件，列表消失

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: README（阶段1交付说明与验收清单）"
```

---

## 计划自检记录（writing-plans Self-Review）

- **Spec 覆盖（阶段 1 范围）**：数据模型→Task 2；登录→Task 3/4；任务 CRUD→Task 5；子任务/资源→Task 6；学习事件与 memo→Task 7；统计→Task 8；学习池列表→Task 9；任务详情页→Task 10-13；基础首页→Task 14；验收→Task 15。spec §5 的 timers 表属阶段 2 计时器，不在本计划（Global Constraints 已注明）。
- **类型一致性**：`Db/createDb/getDb`（Task 2）→ 全部 service；`TaskWithStats`（Task 5）→ Task 8/9；`apiError/NotFoundError/ConflictError`（Task 5 Step 3 定义，Task 6/7 复用）；`api()`（Task 9）→ Task 10-14 客户端组件。
- **占位符**：无 TBD/TODO；所有 handlers、组件、测试均给出完整代码。



