# KoalaGrow 阶段 2 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 补齐学习体验闭环：热力图、正计时、一键复制、问题汇总、memo 时间线、全局搜索，外加两个审查缺口（手动排序、筛选 chips）与一波客户端健壮性修缮。

**Architecture:** 沿用阶段 1 分层（RSC 直读 + thin handler + service 纯函数 + `.all()` 同步链）。新增 timers 表（全局单例行）与 4 个小 service；热力图为自绘 CSS 网格组件（无图表库），色板已经 dataviz 校验器验证。

**Tech Stack:** 不新增任何依赖（热力图纯 CSS/TS；复制用 navigator.clipboard；tooltip 自绘）。

**Spec:** `docs/superpowers/specs/2026-09-13-koalagrow-design.md`（§6.2 热力图、§6.4 计时器、§6.5 一键复制、§6.1 questions/memos 页、§6.6 搜索）

## Global Constraints

- 沿用阶段 1 全部约束（TS strict、ISO 时间戳、`YYYY-MM-DD` 日期、中文文案、英文状态名、`npx vitest run`、`feat|fix|chore|docs: 中文描述`、drizzle 查询链尾 `.all()`/`.returning().all()` 同步形态、Next 16 proxy/params Promise、密码只在 .env.local）
- 热力图色板固定：0档 `#f3f4f6`、1档 `#d1fae5`、2档 `#34d399`、3档 `#059669`、4档 `#065f46`（相邻档 ΔE≥15.5、CVD 通过、亮度单调，已跑 dataviz validate_palette 验证）；档位阈值：0 / 1–15 / 16–30 / 31–60 / 61+ 分钟，纯 memo 无时长日=1档；格间 2px 间隙、圆角 2px；附"少→多"图例与逐格 tooltip
- 计时器：全局单例（timers 表 id 恒为 1）；停止生成 `source:"timer"` 学习事件；elapsed>480 分钟且未显式给时长 → 抛 ConflictError（UI 必须让用户填时长）；取消不生成事件
- 日期一律 date-fns 本地 `format(new Date(), "yyyy-MM-dd")`，禁止 `toISOString().slice(0,10)`
- 阶段 2 不做：PWA、备份脚本、部署（阶段 3）
- 当前测试基线：36 个（阶段 1），本计划任务按序递增

## 文件结构总览（新增/修改）

```
src/
├── db/schema.ts                        # +timers 表（Task 2）
├── lib/services/
│   ├── heatmap.ts                      # T1 日聚合+分档
│   ├── timers.ts                       # T2 计时器状态机
│   ├── questions.ts                    # T5 未解决"？"聚合
│   ├── memos.ts                        # T6 范围 memo 列表
│   └── search.ts                       # T7 跨域搜索+LIKE 转义
├── lib/copy.ts                         # T4 MD/JSON 生成器（纯函数）
├── components/
│   ├── Heatmap.tsx                     # T1（client，tooltip+图例+滚动）
│   ├── TimerCard.tsx                   # T3（client，实时跳秒+停止弹窗）
│   ├── StartTimerButton.tsx            # T3（client，任务页）
│   ├── CopyButton.tsx                  # T4（client，MD/JSON 切换）
│   ├── CopyAllQuestionsButton.tsx      # T5
│   └── SearchBox.tsx                   # T7（client，TopBar）
├── app/(app)/
│   ├── page.tsx                        # T1 挂热力图、T3 挂 TimerCard、T5 挂 ❓卡片
│   ├── questions/page.tsx              # T5
│   ├── memos/page.tsx                  # T6
│   ├── search/page.tsx                 # T7
│   └── tasks/page.tsx                  # T9 筛选 chips
│   └── tasks/[id]/page.tsx             # T3 开始按钮、T4 复制按钮、T8 key={task.id}
├── components/TopBar.tsx               # T5/T6/T7 导航与搜索框
├── components/SubtaskList.tsx          # T8 上下移+常显按钮+回滚
├── components/ResourceList.tsx         # T8 同上
├── components/EventTimeline.tsx        # T8 删除回滚+常显按钮
├── components/NewTaskButton.tsx        # T8 dialog a11y + Esc
├── components/QuickMemo.tsx            # T8 错误红色
├── lib/client.ts                       # T8 headers 合并+2xx 兜底
├── lib/validation.ts                   # T8 中文 message 补全
└── app/api/
    ├── timer/route.ts                  # T3 GET/POST
    ├── timer/stop/route.ts             # T3 POST
    ├── timer/cancel/route.ts           # T3 POST
    ├── subtasks/[id]/move/route.ts     # T8
    └── resources/[id]/move/route.ts    # T8
tests/
├── services-heatmap.test.ts  services-timers.test.ts  copy.test.ts
├── services-questions.test.ts  services-memos.test.ts  services-search.test.ts
└── services-move.test.ts
vitest.config.mts                       # T8（由 .ts 改名，消 ESM 警告）
README.md                               # T10
```

---

### Task 1: 热力图——聚合服务、分档与组件，挂载首页

**Files:**
- Create: `src/lib/services/heatmap.ts`、`src/components/Heatmap.tsx`、`tests/services-heatmap.test.ts`
- Modify: `src/app/(app)/page.tsx`（问候语下方插入热力图区块）

**Interfaces:**
- Consumes: `Db`、`learningEvents` 表、date-fns
- Produces:
  - `type DayActivity = { date: string; minutes: number; eventCount: number; memoCount: number }`
  - `heatmapDays(db: Db, endDate: string, weeks = 52): DayActivity[]`（[endDate-weeks*7+1, endDate] 每天连续填充，缺数补零）
  - `activityLevel(day: DayActivity): 0 | 1 | 2 | 3 | 4`
  - `<Heatmap days={DayActivity[]} />` client 组件

- [ ] **Step 1: 写失败测试 tests/services-heatmap.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createEvent } from "@/lib/services/events";
import { heatmapDays, activityLevel } from "@/lib/services/heatmap";

let db: Db;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
});

describe("heatmapDays", () => {
  it("区间每天连续填充，无数据补零；聚合分钟/事件数/memo数", () => {
    const t = createTask(db, { title: "t" });
    createEvent(db, t.id, { eventDate: "2026-09-10", durationMin: 45, memo: "a" });
    createEvent(db, t.id, { eventDate: "2026-09-10", memo: "b" }); // 纯 memo
    createEvent(db, t.id, { eventDate: "2026-09-11", durationMin: 20 });
    const days = heatmapDays(db, "2026-09-14", 1); // 一周：09-08..09-14
    expect(days).toHaveLength(7);
    expect(days[0].date).toBe("2026-09-08");
    expect(days[6].date).toBe("2026-09-14");
    const d10 = days.find((d) => d.date === "2026-09-10")!;
    expect(d10.minutes).toBe(45);
    expect(d10.eventCount).toBe(2);
    expect(d10.memoCount).toBe(2);
    const d14 = days.find((d) => d.date === "2026-09-14")!;
    expect(d14.eventCount).toBe(0);
    // 区间外不聚合
    expect(days.every((d) => d.date <= "2026-09-14")).toBe(true);
  });
});

describe("activityLevel", () => {
  const mk = (minutes: number, eventCount = 1) => ({ date: "2026-09-10", minutes, eventCount, memoCount: 0 });
  it("阈值边界：0/15→1档，16/30→2档，31/60→3档，61+→4档；无事件→0档", () => {
    expect(activityLevel({ ...mk(0, 0) })).toBe(0);
    expect(activityLevel(mk(0))).toBe(1);      // 纯 memo 日=1档
    expect(activityLevel(mk(15))).toBe(1);
    expect(activityLevel(mk(16))).toBe(2);
    expect(activityLevel(mk(30))).toBe(2);
    expect(activityLevel(mk(31))).toBe(3);
    expect(activityLevel(mk(60))).toBe(3);
    expect(activityLevel(mk(61))).toBe(4);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-heatmap.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/lib/services/heatmap.ts**

```ts
import { and, gte, sql } from "drizzle-orm";
import { format } from "date-fns";
import type { Db } from "@/db";
import { learningEvents } from "@/db/schema";

export type DayActivity = {
  date: string;
  minutes: number;
  eventCount: number;
  memoCount: number;
};

/** [endDate - weeks*7 + 1, endDate] 每天的学习聚合，缺数补零（连续日历） */
export function heatmapDays(db: Db, endDate: string, weeks = 52): DayActivity[] {
  const end = new Date(`${endDate}T00:00:00`);
  const start = new Date(end);
  start.setDate(start.getDate() - weeks * 7 + 1);
  const startStr = format(start, "yyyy-MM-dd");

  const rows = db
    .select({
      date: learningEvents.eventDate,
      minutes: sql<number>`coalesce(sum(${learningEvents.durationMin}), 0)`,
      eventCount: sql<number>`count(*)`,
      memoCount: sql<number>`count(${learningEvents.memo})`,
    })
    .from(learningEvents)
    .where(and(gte(learningEvents.eventDate, startStr), sql`${learningEvents.eventDate} <= ${endDate}`))
    .groupBy(learningEvents.eventDate)
    .all();
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const days: DayActivity[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const ds = format(d, "yyyy-MM-dd");
    const r = byDate.get(ds);
    days.push({
      date: ds,
      minutes: Number(r?.minutes ?? 0),
      eventCount: Number(r?.eventCount ?? 0),
      memoCount: Number(r?.memoCount ?? 0),
    });
  }
  return days;
}

/** 0/1–15/16–30/31–60/61+ 分钟五档；纯 memo（0 分钟有事件）日=1 档 */
export function activityLevel(day: DayActivity): 0 | 1 | 2 | 3 | 4 {
  if (day.eventCount === 0) return 0;
  if (day.minutes <= 15) return 1;
  if (day.minutes <= 30) return 2;
  if (day.minutes <= 60) return 3;
  return 4;
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/services-heatmap.test.ts`
Expected: 2 passed（总 38）。

- [ ] **Step 5: 写 src/components/Heatmap.tsx（dataviz 规范落地）**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { activityLevel, type DayActivity } from "@/lib/services/heatmap";

// 色板已过 dataviz 校验（相邻档 ΔE≥15.5、亮度单调、CVD 通过），勿随意改值
const LEVEL_COLORS = ["#f3f4f6", "#d1fae5", "#34d399", "#059669", "#065f46"] as const;

function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00`).getDay(); // 0=周日
}

export default function Heatmap({ days }: { days: DayActivity[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; day: DayActivity } | null>(null);

  // 默认滚到最右（最新一周）；窄屏自然横向滚动 ≈ 手机看最近几周
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  // 按周分列：第一列从区间首日所在周开始，末尾补齐到周六
  const columns: (DayActivity | null)[][] = [];
  let col: (DayActivity | null)[] = new Array(weekdayOf(days[0].date)).fill(null);
  for (const d of days) {
    col.push(d);
    if (col.length === 7) {
      columns.push(col);
      col = [];
    }
  }
  if (col.length) {
    while (col.length < 7) col.push(null);
    columns.push(col);
  }

  return (
    <section className="rounded-xl bg-white p-5 shadow-sm">
      <h2 className="mb-3 font-semibold">🔥 学习活动</h2>
      <div
        ref={scroller}
        className="overflow-x-auto pb-1"
        onMouseLeave={() => setTip(null)}
        role="img"
        aria-label={`过去一年学习热力图，共 ${days.reduce((s, d) => s + d.eventCount, 0)} 条学习记录`}
      >
        <div className="relative inline-flex gap-[2px]">
          {columns.map((week, wi) => {
            const firstDay = week.find(Boolean);
            const monthStart =
              firstDay && (wi === 0 || Number(firstDay.date.slice(5, 7)) !== Number(columns[wi - 1].find(Boolean)!.date.slice(5, 7)));
            return (
              <div key={wi} className="flex flex-col gap-[2px]">
                <span className="h-4 text-[10px] leading-4 text-gray-400">
                  {monthStart ? `${Number(firstDay!.date.slice(5, 7))}月` : ""}
                </span>
                {week.map((d, di) => (
                  <div
                    key={di}
                    className="h-3 w-3 rounded-[2px]"
                    style={{ backgroundColor: d ? LEVEL_COLORS[activityLevel(d)] : "transparent" }}
                    onMouseEnter={(e) =>
                      d &&
                      setTip({
                        x: e.currentTarget.getBoundingClientRect().left,
                        y: e.currentTarget.getBoundingClientRect().top,
                        day: d,
                      })
                    }
                  />
                ))}
              </div>
            );
          })}
          {tip && (
            <div
              className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-full rounded-md bg-gray-900 px-2 py-1 text-xs whitespace-nowrap text-white shadow"
              style={{ left: tip.x + 6, top: tip.y - 4 }}
            >
              {tip.day.date} · {tip.day.minutes} 分钟 · {tip.day.memoCount} 条 memo
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1 text-xs text-gray-400">
        <span>少</span>
        {LEVEL_COLORS.map((c) => (
          <span key={c} className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: c }} />
        ))}
        <span>多</span>
      </div>
    </section>
  );
}
```

- [ ] **Step 6: 首页挂载**

`src/app/(app)/page.tsx`：import `format` 已有；追加：

```tsx
import Heatmap from "@/components/Heatmap";
import { heatmapDays } from "@/lib/services/heatmap";
// HomePage() 内，QuickMemo 区块之后：
const days = heatmapDays(db, today, 52);
// JSX 中 QuickMemo 后插入：
<Heatmap days={days} />
```

- [ ] **Step 7: 构建 + 手动验收 + Commit**

Run: `npx vitest run`（38 全绿）+ `npm run build`；dev 后：首页出现热力图（无数据全灰格）；用快速 memo 记一笔 → 刷新后今天格子变绿（1档）；悬停显示日期/分钟/memo 数；窄窗口可横向滚动且初始在最右。

```bash
git add src/lib/services/heatmap.ts src/components/Heatmap.tsx "src/app/(app)/page.tsx" tests/services-heatmap.test.ts
git commit -m "feat: 首页学习热力图（52周日聚合+五档色+tooltip）"
```

---

### Task 2: 计时器——timers 表迁移与服务（TDD）

**Files:**
- Modify: `src/db/schema.ts`（追加 timers 表）
- Create: `src/lib/services/timers.ts`、`tests/services-timers.test.ts`
- Create: `drizzle/` 新迁移（drizzle-kit generate）

**Interfaces:**
- Consumes: `Db`、`tasks`/`learningEvents` 表、`NotFoundError/ConflictError`
- Produces:
  - `type ActiveTimer = { taskId: number; taskTitle: string; startedAt: string } | null`
  - `getActiveTimer(db): ActiveTimer`（无计时返回 null）
  - `startTimer(db, taskId: number): ActiveTimer`（任务不存在抛 NotFoundError；已有计时抛 ConflictError("已有进行中的计时")）
  - `stopTimer(db, opts: { memo?: string | null; durationMin?: number | null }): { event: LearningEvent }`（无计时抛 NotFoundError；elapsed = now-startedAt 取整分钟；未显式给时长且 elapsed>480 抛 ConflictError("计时超过 8 小时，请填写实际时长")；生成今天 `source:"timer"` 事件并清行）
  - `cancelTimer(db): void`（清行不生成事件；无行抛 NotFoundError）

- [ ] **Step 1: 写失败测试 tests/services-timers.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { timers } from "@/db/schema";
import { createTask, getTaskDetail } from "@/lib/services/tasks";
import { getActiveTimer, startTimer, stopTimer, cancelTimer } from "@/lib/services/timers";
import { NotFoundError, ConflictError } from "@/lib/errors";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "MySQL" }).id;
});

/** 以受控 startedAt 直写 timers 行（测 elapsed 计算用） */
function seedTimer(db: Db, taskId: number, startedAt: string) {
  db.insert(timers).values({ id: 1, taskId, startedAt }).run();
}

describe("startTimer / getActiveTimer", () => {
  it("开始后可读到任务名与开始时间", () => {
    const t = startTimer(db, taskId);
    expect(t).toMatchObject({ taskId, taskTitle: "MySQL" });
    expect(typeof t?.startedAt).toBe("string");
    expect(getActiveTimer(db)?.taskId).toBe(taskId);
  });
  it("重复开始抛 ConflictError；任务不存在抛 NotFoundError", () => {
    startTimer(db, taskId);
    expect(() => startTimer(db, taskId)).toThrow(ConflictError);
    expect(() => startTimer(db, 999)).toThrow(NotFoundError);
  });
});

describe("stopTimer", () => {
  it("45 分钟前开始 → 生成 45min 事件并清行", () => {
    seedTimer(db, taskId, new Date(Date.now() - 45.2 * 60_000).toISOString());
    const { event } = stopTimer(db, { memo: "看了 LRU" });
    expect(event.durationMin).toBe(45);
    expect(event.memo).toBe("看了 LRU");
    expect(event.source).toBe("timer");
    expect(getActiveTimer(db)).toBeNull();
    expect(getTaskDetail(db, taskId).events).toHaveLength(1);
  });
  it("未显式时长且 elapsed>480 分钟抛 ConflictError，计时保留", () => {
    seedTimer(db, taskId, new Date(Date.now() - 9 * 60 * 60_000).toISOString());
    expect(() => stopTimer(db, {})).toThrow(ConflictError);
    expect(getActiveTimer(db)).not.toBeNull();
  });
  it("显式给时长可停止超长计时；无计时抛 NotFoundError", () => {
    seedTimer(db, taskId, new Date(Date.now() - 9 * 60 * 60_000).toISOString());
    const { event } = stopTimer(db, { durationMin: 120 });
    expect(event.durationMin).toBe(120);
    expect(() => stopTimer(db, {})).toThrow(NotFoundError);
  });
});

describe("cancelTimer", () => {
  it("清行且不生成事件；无行抛 NotFoundError", () => {
    startTimer(db, taskId);
    cancelTimer(db);
    expect(getActiveTimer(db)).toBeNull();
    expect(getTaskDetail(db, taskId).events).toHaveLength(0);
    expect(() => cancelTimer(db)).toThrow(NotFoundError);
  });
});
```

- [ ] **Step 2: schema 追加 timers 表并生成迁移**

`src/db/schema.ts` 末尾追加：

```ts
export const timers = sqliteTable("timers", {
  id: integer("id").primaryKey(), // 固定 1：全局单例计时器
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  startedAt: text("started_at").notNull(), // ISO 8601
});
export type Timer = typeof timers.$inferSelect;
```

```bash
npx drizzle-kit generate
```

Expected: `drizzle/` 新增 0001_*.sql，含 CREATE TABLE timers（id INTEGER PRIMARY KEY，无 autoincrement）。

- [ ] **Step 3: 跑测试确认失败**

Run: `npx vitest run tests/services-timers.test.ts`
Expected: FAIL，`@/lib/services/timers` 不存在。

- [ ] **Step 4: 写 src/lib/services/timers.ts**

```ts
import { eq } from "drizzle-orm";
import { format } from "date-fns";
import type { Db } from "@/db";
import { tasks, timers, learningEvents, type LearningEvent } from "@/db/schema";
import { NotFoundError, ConflictError } from "@/lib/errors";

export type ActiveTimer = { taskId: number; taskTitle: string; startedAt: string } | null;

export function getActiveTimer(db: Db): ActiveTimer {
  const [row] = db
    .select({ taskId: timers.taskId, startedAt: timers.startedAt, taskTitle: tasks.title })
    .from(timers)
    .innerJoin(tasks, eq(timers.taskId, tasks.id))
    .where(eq(timers.id, 1))
    .all();
  return row ?? null;
}

export function startTimer(db: Db, taskId: number): ActiveTimer {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).all();
  if (!task) throw new NotFoundError("任务不存在");
  if (getActiveTimer(db)) throw new ConflictError("已有进行中的计时，请先停止或取消");
  db.insert(timers).values({ id: 1, taskId, startedAt: new Date().toISOString() }).run();
  return getActiveTimer(db);
}

export function stopTimer(
  db: Db,
  opts: { memo?: string | null; durationMin?: number | null },
): { event: LearningEvent } {
  const active = getActiveTimer(db);
  if (!active) throw new NotFoundError("没有进行中的计时");
  const elapsedMin = Math.max(1, Math.round((Date.now() - new Date(active.startedAt).getTime()) / 60_000));
  const duration = opts.durationMin ?? elapsedMin;
  if (opts.durationMin == null && elapsedMin > 480) {
    throw new ConflictError("计时超过 8 小时，请填写实际时长后停止");
  }
  const [event] = db
    .insert(learningEvents)
    .values({
      taskId: active.taskId,
      eventDate: format(new Date(), "yyyy-MM-dd"), // 服务器本地日期（README 注明 Asia/Shanghai）
      durationMin: duration,
      memo: opts.memo ?? null,
      source: "timer",
      createdAt: new Date().toISOString(),
    })
    .returning()
    .all();
  db.delete(timers).where(eq(timers.id, 1)).run();
  return { event };
}

export function cancelTimer(db: Db): void {
  const [row] = db.delete(timers).where(eq(timers.id, 1)).returning().all();
  if (!row) throw new NotFoundError("没有进行中的计时");
}
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx vitest run tests/services-timers.test.ts`
Expected: 7 passed（总 45）。

- [ ] **Step 6: Commit**

```bash
git add src/db/schema.ts drizzle src/lib/services/timers.ts tests/services-timers.test.ts
git commit -m "feat: 计时器表与服务（全局单例/8小时安全阀/生成timer事件）"
```

---

### Task 3: 计时器——API、首页计时卡片与任务页开始按钮

**Files:**
- Create: `src/app/api/timer/route.ts`、`src/app/api/timer/stop/route.ts`、`src/app/api/timer/cancel/route.ts`、`src/components/TimerCard.tsx`、`src/components/StartTimerButton.tsx`
- Modify: `src/app/(app)/page.tsx`（挂 TimerCard）、`src/app/(app)/tasks/[id]/page.tsx`（挂开始按钮）

**Interfaces:**
- Consumes: Task 2 的 `getActiveTimer/startTimer/stopTimer/cancelTimer`、`api()`
- Produces:
  - `GET /api/timer` → `{ timer: ActiveTimer }`；`POST /api/timer {taskId}` → 201 `{ timer }`（409 已有计时）
  - `POST /api/timer/stop { memo?, durationMin? }` → 200 `{ event }`（409 需填时长）
  - `POST /api/timer/cancel` → 204
  - `<TimerCard initialTimer={ActiveTimer} />`（null 时不渲染；实时跳秒；停止弹窗含 memo/时长修正/放弃）
  - `<StartTimerButton taskId={} activeTimer={ActiveTimer} />`（无计时→开始；任意计时中→禁用并显示占用任务名）

- [ ] **Step 1: 写 3 个 route handlers**

`src/app/api/timer/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getActiveTimer, startTimer } from "@/lib/services/timers";
import { apiError } from "@/lib/errors";

export async function GET() {
  return NextResponse.json({ timer: getActiveTimer(getDb()) });
}

const startSchema = z.object({ taskId: z.number().int().positive("taskId 必须为正整数") });

export async function POST(req: NextRequest) {
  try {
    const { taskId } = startSchema.parse(await req.json());
    return NextResponse.json({ timer: startTimer(getDb(), taskId) }, { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/timer/stop/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { stopTimer } from "@/lib/services/timers";
import { apiError } from "@/lib/errors";

const stopSchema = z.object({
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
  durationMin: z.number().int().min(0, "时长不能为负").max(24 * 60).nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const input = stopSchema.parse(await req.json());
    return NextResponse.json({ event: stopTimer(getDb(), input) });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/timer/cancel/route.ts`：

```ts
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cancelTimer } from "@/lib/services/timers";
import { apiError } from "@/lib/errors";

export async function POST() {
  try {
    cancelTimer(getDb());
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

- [ ] **Step 2: 写 src/components/TimerCard.tsx**

```tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { ActiveTimer } from "@/lib/services/timers";

function fmtElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}

export default function TimerCard({ initialTimer }: { initialTimer: ActiveTimer }) {
  const router = useRouter();
  const [timer, setTimer] = useState(initialTimer);
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const [memo, setMemo] = useState("");
  const [duration, setDuration] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!timer) return null;

  const elapsedMs = now - new Date(timer.startedAt).getTime();
  const elapsedMin = Math.max(1, Math.round(elapsedMs / 60_000));
  const over8h = elapsedMin > 480;

  function openDialog() {
    setMemo("");
    setDuration(over8h ? "" : String(elapsedMin));
    setError("");
    setOpen(true);
  }

  async function stop() {
    setBusy(true);
    setError("");
    try {
      await api("/api/timer/stop", {
        method: "POST",
        body: JSON.stringify({
          memo: memo.trim() || null,
          durationMin: duration ? Number(duration) : null,
        }),
      });
      setOpen(false);
      setTimer(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!confirm("放弃本次计时？（不生成学习记录）")) return;
    setBusy(true);
    try {
      await api("/api/timer/cancel", { method: "POST" });
      setOpen(false);
      setTimer(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl bg-gray-900 p-5 text-white shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-gray-400">⏱ 正在学习</div>
          <div className="mt-1 font-semibold">{timer.taskTitle}</div>
        </div>
        <div className="font-mono text-3xl font-bold tabular-nums">{fmtElapsed(elapsedMs)}</div>
      </div>
      <button
        onClick={openDialog}
        className="mt-3 w-full rounded-lg bg-white/10 py-2 text-sm hover:bg-white/20"
      >
        停止并记录
      </button>

      {open && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/50 px-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-gray-900 shadow-lg" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">停止计时</h2>
            <p className="text-sm text-gray-500">
              已计时 {fmtElapsed(elapsedMs)}{over8h && <span className="text-red-600">（超过 8 小时，请填写实际学习时长）</span>}
            </p>
            <input
              type="number" min={0} max={1440} value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="学习时长（分钟）"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
            <textarea
              value={memo} onChange={(e) => setMemo(e.target.value)} rows={3}
              placeholder="这次学了什么？（memo，可选）"
              className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-gray-500 focus:outline-none"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button onClick={cancel} disabled={busy} className="rounded-lg px-3 py-2 text-sm text-gray-500 hover:bg-gray-100">
                放弃不计
              </button>
              <div className="flex gap-2">
                <button onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">继续计时</button>
                <button
                  onClick={stop}
                  disabled={busy || (over8h && !duration)}
                  className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
                >
                  {busy ? "保存中…" : "停止并记录"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 3: 写 src/components/StartTimerButton.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { ActiveTimer } from "@/lib/services/timers";

export default function StartTimerButton({
  taskId,
  activeTimer,
}: {
  taskId: number;
  activeTimer: ActiveTimer;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mine = activeTimer?.taskId === taskId;

  async function start() {
    setBusy(true);
    setError("");
    try {
      await api("/api/timer", { method: "POST", body: JSON.stringify({ taskId }) });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (mine) {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-sm text-gray-600">
        ⏱ 本任务计时中，去首页停止并记录
      </div>
    );
  }
  if (activeTimer) {
    return (
      <div className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm text-gray-500">
        ⏱ 「{activeTimer.taskTitle}」计时中，先停止它
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={start}
        disabled={busy}
        className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm text-white hover:bg-emerald-500 disabled:opacity-50"
      >
        {busy ? "开始中…" : "▶ 开始学习（正计时）"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
```

- [ ] **Step 4: 页面挂载**

`src/app/(app)/page.tsx`：`import TimerCard from "@/components/TimerCard"; import { getActiveTimer } from "@/lib/services/timers";`；`HomePage()` 内 `const timer = getActiveTimer(db);`；在"今日学习"大数字区块**之前**插入 `<TimerCard initialTimer={timer} />`。

`src/app/(app)/tasks/[id]/page.tsx`：`import StartTimerButton from "@/components/StartTimerButton"; import { getActiveTimer } from "@/lib/services/timers";`；`TaskDetailPage()` 内 `const timer = getActiveTimer(getDb());`；在 TaskBasicInfo 区块内（该 section 之后、NotesEditor 之前）插入：

```tsx
<StartTimerButton taskId={detail.task.id} activeTimer={timer} />
```

- [ ] **Step 5: 构建 + 手动验收 + Commit**

Run: `npx vitest run`（45 全绿）+ `npm run build`；dev 后：任务页点"开始学习"→ 首页出现黑色计时卡实时跳秒；关掉标签页重开首页计时仍在走（服务器状态）；停止 → 填 memo → 今天 timeline 出现 `source=timer` 事件、今日分钟数增加；再开一个 9 小时前的计时（可用 sqlite3 直改 timers.started_at）→ 停止时提示填时长；"放弃不计"不生成事件。

```bash
git add src/app/api/timer src/components/TimerCard.tsx src/components/StartTimerButton.tsx "src/app/(app)/page.tsx" "src/app/(app)/tasks/[id]/page.tsx"
git commit -m "feat: 正计时端到端（API/首页计时卡/任务页开始/停止弹窗）"
```

---

### Task 4: 一键复制——MD/JSON 生成器（TDD）与 CopyButton

**Files:**
- Create: `src/lib/copy.ts`、`tests/copy.test.ts`、`src/components/CopyButton.tsx`
- Modify: `src/app/(app)/tasks/[id]/page.tsx`（TaskBasicInfo 后挂载）

**Interfaces:**
- Consumes: `getTaskDetail` 返回形状、行类型
- Produces:
  - `type TaskDetailData = { task: Task; subtasks: Subtask[]; resources: Resource[]; events: LearningEvent[] }`
  - `taskToMarkdown(d: TaskDetailData): string`
  - `taskToJson(d: TaskDetailData): string`
  - `<CopyButton data={TaskDetailData} />`（MD/JSON 切换 + clipboard 写入）

- [ ] **Step 1: 写失败测试 tests/copy.test.ts**

```ts
import { describe, it, expect } from "vitest";
import { taskToMarkdown, taskToJson } from "@/lib/copy";
import type { TaskDetailData } from "@/lib/copy";

const NOW = "2026-09-13T10:00:00.000Z";

function makeData(overrides: Partial<TaskDetailData["task"]> = {}, withChildren = true): TaskDetailData {
  return {
    task: {
      id: 1, title: "MySQL InnoDB", category: "数据库", tags: '["mysql","db"]',
      status: "in_progress", progress: 70, notes: "## 索引\n- B+树", questions: "为什么 RR 下有 gap lock？",
      createdAt: NOW, startedAt: NOW, completedAt: null, updatedAt: NOW,
      ...overrides,
    },
    subtasks: withChildren
      ? [{ id: 11, taskId: 1, title: "Buffer Pool", done: 1, notes: "看完了", sortOrder: 0 },
         { id: 12, taskId: 1, title: "LRU", done: 0, notes: "", sortOrder: 1 }]
      : [],
    resources: withChildren
      ? [{ id: 21, taskId: 1, title: "官方文档", url: "https://dev.mysql.com", note: "第14章", sortOrder: 0 }]
      : [],
    events: withChildren
      ? [{ id: 31, taskId: 1, eventDate: "2026-09-10", durationMin: 45, memo: "看了 Buffer Pool", source: "manual", createdAt: NOW },
         { id: 32, taskId: 1, eventDate: "2026-09-12", durationMin: null, memo: "打卡", source: "manual", createdAt: NOW }]
      : [],
  };
}

describe("taskToMarkdown", () => {
  it("完整数据生成 spec §6.5 模板", () => {
    const md = taskToMarkdown(makeData());
    expect(md).toContain("# Learning Task");
    expect(md).toContain("## Topic\nMySQL InnoDB");
    expect(md).toContain("## Progress\n70%");
    expect(md).toContain("## Questions\n为什么 RR 下有 gap lock？");
    expect(md).toContain("## What I learned\n## 索引\n- B+树");
    expect(md).toContain("- [x] Buffer Pool");
    expect(md).toContain("- [ ] LRU");
    expect(md).toContain("笔记: 看完了");
    expect(md).toContain("- [官方文档](https://dev.mysql.com) — 第14章");
    expect(md).toContain("- 2026-09-10 · 45min · 看了 Buffer Pool");
    expect(md).toContain("- 2026-09-12 · 打卡");
    expect(md).toContain("## My current confusion\n为什么 RR 下有 gap lock？");
  });
  it("空子任务/资源/事件/笔记/问题有占位", () => {
    const md = taskToMarkdown(
      makeData({ notes: "", questions: "" }, false),
    );
    expect(md).toContain("## What I learned\n（暂无）");
    expect(md).toContain("（暂无）");
    expect(md).toContain("## Subtasks\n（暂无）");
    expect(md).toContain("## Resources\n（暂无）");
    expect(md).toContain("## Learning History\n（暂无）");
  });
});

describe("taskToJson", () => {
  it("tags 解析回数组，包含子任务/资源/事件", () => {
    const parsed = JSON.parse(taskToJson(makeData()));
    expect(parsed.title).toBe("MySQL InnoDB");
    expect(parsed.tags).toEqual(["mysql", "db"]);
    expect(parsed.subtasks).toHaveLength(2);
    expect(parsed.resources).toHaveLength(1);
    expect(parsed.events).toHaveLength(2);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/copy.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/lib/copy.ts**

```ts
import type { Task, Subtask, Resource, LearningEvent } from "@/db/schema";

export type TaskDetailData = {
  task: Task;
  subtasks: Subtask[];
  resources: Resource[];
  events: LearningEvent[];
};

const orNone = (s: string) => (s.trim() ? s : "（暂无）");

export function taskToMarkdown(d: TaskDetailData): string {
  const { task, subtasks, resources, events } = d;
  const lines: string[] = [
    "# Learning Task",
    "",
    "## Topic",
    task.title,
    "",
    "## Progress",
    `${task.progress}%`,
    "",
    "## Questions",
    orNone(task.questions),
    "",
    "## What I learned",
    orNone(task.notes),
    "",
    "## Subtasks",
  ];
  if (subtasks.length === 0) lines.push("（暂无）");
  for (const s of subtasks) {
    lines.push(`- [${s.done ? "x" : " "}] ${s.title}`);
    if (s.notes.trim()) lines.push(`  - 笔记: ${s.notes.replace(/\n/g, "\n    ")}`);
  }
  lines.push("", "## Resources");
  if (resources.length === 0) lines.push("（暂无）");
  for (const r of resources) {
    lines.push(r.note.trim() ? `- [${r.title}](${r.url}) — ${r.note}` : `- [${r.title}](${r.url})`);
  }
  lines.push("", "## Learning History");
  if (events.length === 0) lines.push("（暂无）");
  for (const e of events) {
    lines.push(`- ${e.eventDate} · ${e.durationMin != null ? `${e.durationMin}min` : "打卡"}${e.memo ? ` · ${e.memo}` : ""}`);
  }
  lines.push("", "## My current confusion", orNone(task.questions), "");
  return lines.join("\n");
}

export function taskToJson(d: TaskDetailData): string {
  return JSON.stringify(
    {
      ...d.task,
      tags: JSON.parse(d.task.tags) as string[],
      subtasks: d.subtasks,
      resources: d.resources,
      events: d.events,
    },
    null,
    2,
  );
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/copy.test.ts`
Expected: 3 passed（总 48）。

- [ ] **Step 5: 写 src/components/CopyButton.tsx**

```tsx
"use client";

import { useState } from "react";
import { taskToMarkdown, taskToJson, type TaskDetailData } from "@/lib/copy";

export default function CopyButton({ data }: { data: TaskDetailData }) {
  const [format, setFormat] = useState<"md" | "json">("md");
  const [state, setState] = useState<"idle" | "done">("idle");

  async function copy() {
    const text = format === "md" ? taskToMarkdown(data) : taskToJson(data);
    await navigator.clipboard.writeText(text);
    setState("done");
    setTimeout(() => setState("idle"), 1500);
  }

  return (
    <div className="flex items-center gap-1">
      <div className="flex overflow-hidden rounded-lg border border-gray-200 text-xs">
        <button
          onClick={() => setFormat("md")}
          className={`px-2 py-1 ${format === "md" ? "bg-gray-900 text-white" : "bg-white text-gray-500"}`}
        >
          MD
        </button>
        <button
          onClick={() => setFormat("json")}
          className={`px-2 py-1 ${format === "json" ? "bg-gray-900 text-white" : "bg-white text-gray-500"}`}
        >
          JSON
        </button>
      </div>
      <button
        onClick={copy}
        className="rounded-lg border border-gray-200 px-3 py-1 text-xs text-gray-600 hover:bg-gray-50"
      >
        {state === "done" ? "已复制 ✓" : "复制任务"}
      </button>
    </div>
  );
}
```

- [ ] **Step 6: 详情页挂载 + 验收 + Commit**

`src/app/(app)/tasks/[id]/page.tsx`：`import CopyButton from "@/components/CopyButton";`；在 TaskBasicInfo 区块**内部末尾**（保存按钮之后）或其 section 之后紧跟一行：

```tsx
<div className="flex justify-end">
  <CopyButton data={{ task: detail.task, subtasks: detail.subtasks, resources: detail.resources, events: detail.events }} />
</div>
```

Run: `npx vitest run`（48 全绿）+ `npm run build`；dev 后：详情页切 MD/JSON 复制，粘贴到文本编辑器核对格式与 spec §6.5 模板一致。

```bash
git add src/lib/copy.ts src/components/CopyButton.tsx "src/app/(app)/tasks/[id]/page.tsx" tests/copy.test.ts
git commit -m "feat: 任务一键复制（Markdown/JSON 两种格式）"
```

---

### Task 5: 问题汇总——服务（TDD）、/questions 页、首页 ❓ 卡片

**Files:**
- Create: `src/lib/services/questions.ts`、`tests/services-questions.test.ts`、`src/app/(app)/questions/page.tsx`、`src/components/CopyAllQuestionsButton.tsx`
- Modify: `src/components/TopBar.tsx`（导航加"问题"）、`src/app/(app)/page.tsx`（❓ 卡片）

**Interfaces:**
- Consumes: `Db`、`tasks` 表
- Produces:
  - `type TaskQuestions = { taskId: number; title: string; questions: string }`
  - `openQuestions(db): TaskQuestions[]`（status != completed 且 questions 非空，updatedAt 倒序）
  - `/questions` 页 + `allQuestionsMarkdown(items): string`（CopyAllQuestionsButton 用）
  - 首页 ❓ 卡片：计数 + 前 2 条任务名预览 + 链接

- [ ] **Step 1: 写失败测试 tests/services-questions.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask, updateTask } from "@/lib/services/tasks";
import { openQuestions } from "@/lib/services/questions";

let db: Db;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
});

describe("openQuestions", () => {
  it("只取未完成且 questions 非空的任务", () => {
    const a = createTask(db, { title: "a" });
    const b = createTask(db, { title: "b" });
    const c = createTask(db, { title: "c" });
    updateTask(db, a.id, { questions: "Q-a", updatedAt: a.updatedAt });
    updateTask(db, b.id, { questions: "Q-b", status: "completed", updatedAt: b.updatedAt });
    // c：questions 为空
    const list = openQuestions(db);
    expect(list.map((q) => q.title)).toEqual(["a"]);
    expect(list[0].questions).toBe("Q-a");
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-questions.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/lib/services/questions.ts**

```ts
import { and, desc, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks } from "@/db/schema";

export type TaskQuestions = { taskId: number; title: string; questions: string };

/** 未完成任务的非空"？"卡壳区，updatedAt 倒序 */
export function openQuestions(db: Db): TaskQuestions[] {
  return db
    .select({ taskId: tasks.id, title: tasks.title, questions: tasks.questions })
    .from(tasks)
    .where(and(ne(tasks.status, "completed"), ne(tasks.questions, "")))
    .orderBy(desc(tasks.updatedAt))
    .all();
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/services-questions.test.ts`
Expected: 1 passed（总 49）。

- [ ] **Step 5: 写 /questions 页与 CopyAllQuestionsButton**

`src/components/CopyAllQuestionsButton.tsx`：

```tsx
"use client";

import { useState } from "react";
import type { TaskQuestions } from "@/lib/services/questions";

export function allQuestionsMarkdown(items: TaskQuestions[]): string {
  const lines = ["# 待解决问题", ""];
  for (const q of items) {
    lines.push(`## ${q.title}`, "", q.questions, "");
  }
  return lines.join("\n");
}

export default function CopyAllQuestionsButton({ items }: { items: TaskQuestions[] }) {
  const [state, setState] = useState<"idle" | "done">("idle");
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(allQuestionsMarkdown(items));
        setState("done");
        setTimeout(() => setState("idle"), 1500);
      }}
      disabled={items.length === 0}
      className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
    >
      {state === "done" ? "已复制 ✓" : "复制全部（问 AI）"}
    </button>
  );
}
```

`src/app/(app)/questions/page.tsx`：

```tsx
import Link from "next/link";
import Markdown from "react-markdown";
import { getDb } from "@/db";
import { openQuestions } from "@/lib/services/questions";
import CopyAllQuestionsButton from "@/components/CopyAllQuestionsButton";

export const dynamic = "force-dynamic";

export default function QuestionsPage() {
  const items = openQuestions(getDb());
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">❓ 问题汇总 · {items.length} 个任务</h1>
        <CopyAllQuestionsButton items={items} />
      </div>
      {items.length === 0 ? (
        <p className="py-16 text-center text-gray-400">没有待解决的"？"，去任务详情页记录卡壳点</p>
      ) : (
        items.map((q) => (
          <section key={q.taskId} className="space-y-2 rounded-xl bg-white p-5 shadow-sm">
            <Link href={`/tasks/${q.taskId}`} className="font-semibold text-blue-700 hover:underline">
              {q.title}
            </Link>
            <div className="prose prose-sm max-w-none text-gray-800">
              <Markdown>{q.questions}</Markdown>
            </div>
          </section>
        ))
      )}
    </main>
  );
}
```

- [ ] **Step 6: TopBar 导航 + 首页 ❓ 卡片**

`src/components/TopBar.tsx` 导航区追加（与"学习池"同级）：

```tsx
<Link href="/questions" className="hover:text-gray-900">问题</Link>
<Link href="/memos" className="hover:text-gray-900">Memo</Link>
```

（Memo 链接的页面在 Task 6 落地，先加链接点击 404 属预期中间态；若想避免可在 Task 6 一起加——**裁定：本任务只加"问题"，Memo 链接留 Task 6 加**。）

`src/app/(app)/page.tsx`：在"📚 学习池"区块之前插入 ❓ 卡片：

```tsx
import { openQuestions } from "@/lib/services/questions";
// HomePage() 内：
const questions = openQuestions(db);
// JSX（学习池区块前）：
<section className="rounded-xl bg-white p-5 shadow-sm">
  <h2 className="mb-3 font-semibold">❓ 未解决的问题</h2>
  {questions.length === 0 ? (
    <p className="text-sm text-gray-400">没有卡壳的问题，继续保持</p>
  ) : (
    <>
      <ul className="space-y-2">
        {questions.slice(0, 2).map((q) => (
          <li key={q.taskId} className="flex gap-2 text-sm">
            <span className="w-32 shrink-0 truncate text-gray-400">{q.title}</span>
            <span className="flex-1 truncate text-gray-800">{q.questions.split("\n")[0]}</span>
          </li>
        ))}
      </ul>
      <Link href="/questions" className="mt-2 inline-block text-xs text-blue-700 hover:underline">
        全部 {questions.length} 个任务的问题 →
      </Link>
    </>
  )}
</section>
```

- [ ] **Step 7: 构建 + 手动验收 + Commit**

Run: `npx vitest run`（49 全绿）+ `npm run build`；dev 后：给两个任务写"？"→ 首页卡片出现计数与预览；/questions 分组展示且 Markdown 渲染；"复制全部"粘贴检查格式；TopBar"问题"可跳转。

```bash
git add src/lib/services/questions.ts src/components/CopyAllQuestionsButton.tsx src/components/TopBar.tsx "src/app/(app)/questions" "src/app/(app)/page.tsx" tests/services-questions.test.ts
git commit -m "feat: 问题汇总页与首页问题卡片（一键复制全部）"
```

---

### Task 6: memo 时间线——服务（TDD）与 /memos 页

**Files:**
- Create: `src/lib/services/memos.ts`、`tests/services-memos.test.ts`、`src/app/(app)/memos/page.tsx`
- Modify: `src/components/TopBar.tsx`（加"Memo"导航）

**Interfaces:**
- Consumes: `Db`、`learningEvents/tasks` 表
- Produces:
  - `type MemoItem = { id: number; eventDate: string; durationMin: number | null; memo: string | null; taskTitle: string }`
  - `memosInRange(db, from: string, to: string): MemoItem[]`（含边界，eventDate 倒序 id 倒序）
  - `/memos?from=&to=` 页（默认最近 7 天；GET 表单筛选；按天分组）

- [ ] **Step 1: 写失败测试 tests/services-memos.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createEvent } from "@/lib/services/events";
import { memosInRange } from "@/lib/services/memos";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "MySQL" }).id;
});

describe("memosInRange", () => {
  it("含边界、倒序、带任务名；无 memo 事件也返回", () => {
    createEvent(db, taskId, { eventDate: "2026-09-01", durationMin: 30, memo: "a" });
    createEvent(db, taskId, { eventDate: "2026-09-10", memo: "b" });
    createEvent(db, taskId, { eventDate: "2026-09-10", durationMin: 15 });
    createEvent(db, taskId, { eventDate: "2026-09-11", memo: "c" }); // 边界外
    const list = memosInRange(db, "2026-09-01", "2026-09-10");
    expect(list).toHaveLength(3);
    expect(list[0].eventDate).toBe("2026-09-10");
    expect(list.every((m) => m.taskTitle === "MySQL")).toBe(true);
    expect(list.some((m) => m.memo === null)).toBe(true);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-memos.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/lib/services/memos.ts**

```ts
import { and, desc, gte, lte, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, learningEvents } from "@/db/schema";

export type MemoItem = {
  id: number;
  eventDate: string;
  durationMin: number | null;
  memo: string | null;
  taskTitle: string;
};

/** [from, to] 闭区间内全部学习事件（含无 memo），日期倒序、同日新纪录在前 */
export function memosInRange(db: Db, from: string, to: string): MemoItem[] {
  return db
    .select({
      id: learningEvents.id,
      eventDate: learningEvents.eventDate,
      durationMin: learningEvents.durationMin,
      memo: learningEvents.memo,
      taskTitle: tasks.title,
    })
    .from(learningEvents)
    .innerJoin(tasks, eq(learningEvents.taskId, tasks.id))
    .where(and(gte(learningEvents.eventDate, from), lte(learningEvents.eventDate, to)))
    .orderBy(desc(learningEvents.eventDate), desc(learningEvents.id))
    .all();
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/services-memos.test.ts`
Expected: 1 passed（总 50）。

- [ ] **Step 5: 写 /memos 页**

```tsx
import Link from "next/link";
import { subDays, format } from "date-fns";
import { getDb } from "@/db";
import { memosInRange } from "@/lib/services/memos";

export const dynamic = "force-dynamic";

export default async function MemosPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const to = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : format(new Date(), "yyyy-MM-dd");
  const from =
    sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)
      ? sp.from
      : format(subDays(new Date(to + "T00:00:00"), 6), "yyyy-MM-dd");
  const list = memosInRange(getDb(), from, to);

  const byDate = new Map<string, typeof list>();
  for (const m of list) {
    const arr = byDate.get(m.eventDate) ?? [];
    arr.push(m);
    byDate.set(m.eventDate, arr);
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">🗒 Memo 时间线</h1>
      <form method="get" className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-4 shadow-sm">
        <label className="text-sm text-gray-500">从</label>
        <input type="date" name="from" defaultValue={from}
          className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
        <label className="text-sm text-gray-500">到</label>
        <input type="date" name="to" defaultValue={to}
          className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
        <button type="submit"
          className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm text-white hover:bg-gray-700">
          筛选
        </button>
      </form>
      {byDate.size === 0 ? (
        <p className="py-12 text-center text-gray-400">该时间段还没有学习记录</p>
      ) : (
        [...byDate.entries()].map(([date, items]) => (
          <section key={date} className="rounded-xl bg-white p-5 shadow-sm">
            <h2 className="mb-2 text-xs font-medium text-gray-400">
              {date} · 共 {items.reduce((s, m) => s + (m.durationMin ?? 0), 0)} 分钟
            </h2>
            <ul className="space-y-1.5 border-l-2 border-gray-100 pl-4">
              {items.map((m) => (
                <li key={m.id} className="flex gap-2 text-sm">
                  <span className="w-32 shrink-0 truncate text-gray-500">{m.taskTitle}</span>
                  <span className="flex-1 text-gray-800">
                    {m.memo ?? <span className="text-gray-300">（无 memo）</span>}
                  </span>
                  {m.durationMin != null && <span className="text-xs text-gray-400">{m.durationMin}min</span>}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <p className="text-center text-xs text-gray-400">
        <Link href="/memos" className="hover:text-gray-600">重置为最近 7 天</Link>
      </p>
    </main>
  );
}
```

TopBar 导航追加"Memo"（在"问题"旁）：`<Link href="/memos" className="hover:text-gray-900">Memo</Link>`

- [ ] **Step 6: 构建 + 手动验收 + Commit**

Run: `npx vitest run`（50 全绿）+ `npm run build`；dev 后：/memos 默认最近 7 天按天分组；改日期范围筛选生效；TopBar"Memo"可跳转。

```bash
git add src/lib/services/memos.ts "src/app/(app)/memos" src/components/TopBar.tsx tests/services-memos.test.ts
git commit -m "feat: memo 时间线页（日期范围筛选/按天分组）"
```

---

### Task 7: 全局搜索——服务（TDD）、TopBar 搜索框与 /search 页

**Files:**
- Create: `src/lib/services/search.ts`、`tests/services-search.test.ts`、`src/app/(app)/search/page.tsx`、`src/components/SearchBox.tsx`

**Interfaces:**
- Consumes: `Db`、三张表
- Produces:
  - `escapeLike(q: string): string`（`\ % _` 前加 `\`，配 `ESCAPE '\'`）
  - `type SearchHit = { kind: "task" | "subtask" | "memo"; id: number; taskId?: number; taskTitle?: string; title?: string; eventDate?: string; snippet: string }`
  - `searchAll(db, q, limitPerKind = 20): { tasks: SearchHit[]; subtasks: SearchHit[]; memos: SearchHit[] }`（q 空串→三组空数组）
  - `/search?q=` 页 + TopBar `<SearchBox />`（回车跳转）

- [ ] **Step 1: 写失败测试 tests/services-search.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createSubtask } from "@/lib/services/subtasks";
import { createEvent } from "@/lib/services/events";
import { searchAll, escapeLike } from "@/lib/services/search";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "MySQL InnoDB", notes: "Buffer Pool 笔记" }).id;
  createSubtask(db, taskId, { title: "搞懂 LRU" });
  createEvent(db, taskId, { eventDate: "2026-09-10", memo: "看了 Buffer Pool" });
});

describe("escapeLike", () => {
  it("转义 LIKE 元字符", () => {
    expect(escapeLike("100%")).toBe("100\\%");
    expect(escapeLike("a_b")).toBe("a\\_b");
    expect(escapeLike("c\\d")).toBe("c\\\\d");
  });
});

describe("searchAll", () => {
  it("跨任务标题/笔记、子任务标题、memo 命中，返回分组与片段", () => {
    const r = searchAll(db, "Buffer");
    expect(r.tasks.map((h) => h.title)).toEqual(["MySQL InnoDB"]); // 笔记命中
    expect(r.subtasks).toHaveLength(0);
    expect(r.memos).toHaveLength(1);
    expect(r.memos[0].snippet).toContain("Buffer");
  });
  it("子任务标题命中", () => {
    const r = searchAll(db, "LRU");
    expect(r.subtasks).toHaveLength(1);
    expect(r.subtasks[0].taskTitle).toBe("MySQL InnoDB");
  });
  it("空查询与无命中返回空组；% 不当通配符", () => {
    expect(searchAll(db, "")).toEqual({ tasks: [], subtasks: [], memos: [] });
    expect(searchAll(db, "%").tasks).toHaveLength(0);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-search.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 写 src/lib/services/search.ts**

```ts
import { sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, subtasks, learningEvents } from "@/db/schema";

export type SearchHit = {
  kind: "task" | "subtask" | "memo";
  id: number;
  taskId?: number;
  taskTitle?: string;
  title?: string;
  eventDate?: string;
  snippet: string;
};

/** LIKE 元字符转义（配合 ESCAPE '\' 子句，顺手关掉阶段1 deferred 的通配符问题） */
export function escapeLike(q: string): string {
  return q.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function snippet(text: string, q: string, radius = 30): string {
  const i = text.indexOf(q);
  if (i < 0) return text.slice(0, radius * 2);
  const start = Math.max(0, i - radius);
  const end = Math.min(text.length, i + q.length + radius);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

const hit = (kind: SearchHit["kind"], id: number, snippetText: string, q: string, extra: Partial<SearchHit> = {}): SearchHit =>
  ({ kind, id, snippet: snippet(snippetText, q), ...extra });

export function searchAll(db: Db, q: string, limitPerKind = 20) {
  const query = q.trim();
  if (!query) return { tasks: [] as SearchHit[], subtasks: [] as SearchHit[], memos: [] as SearchHit[] };
  const like = `%${escapeLike(query)}%`;
  const likeCol = (col: unknown) => sql`${col} LIKE ${like} ESCAPE '\\'`;

  const taskRows = db
    .select({ id: tasks.id, title: tasks.title, notes: tasks.notes, questions: tasks.questions, category: tasks.category, tags: tasks.tags })
    .from(tasks)
    .where(sql`${likeCol(tasks.title)} OR ${likeCol(tasks.notes)} OR ${likeCol(tasks.questions)} OR ${likeCol(tasks.category)} OR ${likeCol(tasks.tags)}`)
    .limit(limitPerKind)
    .all();

  const subtaskRows = db
    .select({ id: subtasks.id, title: subtasks.title, notes: subtasks.notes, taskId: tasks.id, taskTitle: tasks.title })
    .from(subtasks)
    .innerJoin(tasks, sql`${subtasks.taskId} = ${tasks.id}`)
    .where(sql`${likeCol(subtasks.title)} OR ${likeCol(subtasks.notes)}`)
    .limit(limitPerKind)
    .all();

  const memoRows = db
    .select({ id: learningEvents.id, memo: learningEvents.memo, eventDate: learningEvents.eventDate, taskId: tasks.id, taskTitle: tasks.title })
    .from(learningEvents)
    .innerJoin(tasks, sql`${learningEvents.taskId} = ${tasks.id}`)
    .where(likeCol(learningEvents.memo))
    .limit(limitPerKind)
    .all();

  return {
    tasks: taskRows.map((r) => {
      const inTitle = r.title.includes(query);
      const inNotes = r.notes.includes(query);
      return hit("task", r.id, inTitle ? r.title : inNotes ? r.notes : r.questions, query, {
        title: r.title,
      });
    }),
    subtasks: subtaskRows.map((r) =>
      hit("subtask", r.id, r.title.includes(query) ? r.title : r.notes ?? "", query, {
        taskId: r.taskId, taskTitle: r.taskTitle, title: r.title,
      }),
    ),
    memos: memoRows.map((r) =>
      hit("memo", r.id, r.memo ?? "", query, {
        taskId: r.taskId, taskTitle: r.taskTitle, eventDate: r.eventDate,
      }),
    ),
  };
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/services-search.test.ts`
Expected: 5 passed（总 55）。

- [ ] **Step 5: 写 SearchBox 与 /search 页**

`src/components/SearchBox.tsx`：

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
      className="flex items-center"
      role="search"
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="搜索任务/子任务/memo…"
        className="w-44 rounded-l-lg border border-gray-200 px-2 py-1 text-sm focus:border-gray-500 focus:outline-none sm:w-56"
      />
      <button type="submit" className="rounded-r-lg border border-l-0 border-gray-200 bg-white px-2 py-1 text-sm text-gray-500 hover:bg-gray-50">
        🔍
      </button>
    </form>
  );
}
```

`src/app/(app)/search/page.tsx`：

```tsx
import Link from "next/link";
import { getDb } from "@/db";
import { searchAll } from "@/lib/services/search";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const r = query ? searchAll(getDb(), query) : { tasks: [], subtasks: [], memos: [] };
  const total = r.tasks.length + r.subtasks.length + r.memos.length;

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">🔍 搜索“{query}” · {total} 条结果</h1>
      {!query && <p className="py-12 text-center text-gray-400">输入关键词开始搜索</p>}
      {query && total === 0 && <p className="py-12 text-center text-gray-400">没有找到相关内容</p>}
      {r.tasks.length > 0 && (
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-semibold">任务 · {r.tasks.length}</h2>
          <ul className="space-y-2">
            {r.tasks.map((h) => (
              <li key={h.id}>
                <Link href={`/tasks/${h.id}`} className="font-medium text-blue-700 hover:underline">{h.title}</Link>
                <p className="mt-0.5 text-xs text-gray-500">{h.snippet}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.subtasks.length > 0 && (
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-semibold">子任务 · {r.subtasks.length}</h2>
          <ul className="space-y-2">
            {r.subtasks.map((h) => (
              <li key={h.id}>
                <Link href={`/tasks/${h.taskId}`} className="text-sm font-medium text-blue-700 hover:underline">
                  {h.title}
                </Link>
                <span className="ml-2 text-xs text-gray-400">属于「{h.taskTitle}」</span>
                <p className="mt-0.5 text-xs text-gray-500">{h.snippet}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.memos.length > 0 && (
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-semibold">Memo · {r.memos.length}</h2>
          <ul className="space-y-2">
            {r.memos.map((h) => (
              <li key={h.id}>
                <Link href={`/tasks/${h.taskId}`} className="text-sm text-blue-700 hover:underline">
                  {h.eventDate} · {h.taskTitle}
                </Link>
                <p className="mt-0.5 text-xs text-gray-600">{h.snippet}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
```

TopBar 导航区右侧（退出按钮前）挂 `<SearchBox />`。

- [ ] **Step 6: 构建 + 手动验收 + Commit**

Run: `npx vitest run`（55 全绿）+ `npm run build`；dev 后：TopBar 搜"LRU"→ 子任务组命中并链接正确；搜 memo 关键词命中；`%` 无通配效果；空词无结果页。

```bash
git add src/lib/services/search.ts src/components/SearchBox.tsx "src/app/(app)/search" src/components/TopBar.tsx tests/services-search.test.ts
git commit -m "feat: 全局搜索（任务/子任务/memo 三组+LIKE转义）"
```

---

### Task 8: 手动排序——move 服务（TDD）、API 与上下移 UI

**Files:**
- Modify: `src/lib/services/subtasks.ts`、`src/lib/services/resources.ts`（各追加 move 函数）
- Create: `src/app/api/subtasks/[id]/move/route.ts`、`src/app/api/resources/[id]/move/route.ts`、`tests/services-move.test.ts`
- Modify: `src/components/SubtaskList.tsx`、`src/components/ResourceList.tsx`（↑↓ 按钮）

**Interfaces:**
- Consumes: `NotFoundError`、既有列表组件 state 模式
- Produces:
  - `moveSubtask(db, id: number, direction: "up" | "down"): Subtask[]`（与相邻行交换 sortOrder，返回该任务重排后全列表；顶/底 no-op 返回原序；无行抛 NotFoundError）
  - `moveResource(db, id: number, direction: "up" | "down"): Resource[]`（同构）
  - `POST /api/subtasks/:id/move { direction }` → 200 `{ items: Subtask[] }`；resources 同构
  - 列表组件 ↑↓ 按钮（边界禁用，成功后整表刷新）

- [ ] **Step 1: 写失败测试 tests/services-move.test.ts**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createSubtask, moveSubtask } from "@/lib/services/subtasks";
import { createResource, moveResource } from "@/lib/services/resources";
import { NotFoundError } from "@/lib/errors";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "t" }).id;
});

describe("moveSubtask", () => {
  it("上移：[a,b,c] 把 c 上移 → [a,c,b]", () => {
    const a = createSubtask(db, taskId, { title: "a" });
    const b = createSubtask(db, taskId, { title: "b" });
    const c = createSubtask(db, taskId, { title: "c" });
    const list = moveSubtask(db, c.id, "up");
    expect(list.map((s) => s.title)).toEqual(["a", "c", "b"]);
    expect(b).toBeDefined();
  });
  it("下移与边界 no-op", () => {
    const a = createSubtask(db, taskId, { title: "a" });
    const b = createSubtask(db, taskId, { title: "b" });
    expect(moveSubtask(db, a.id, "down").map((s) => s.title)).toEqual(["b", "a"]);
    expect(moveSubtask(db, a.id, "down").map((s) => s.title)).toEqual(["b", "a"]); // 已到底，no-op
    expect(moveSubtask(db, b.id, "up").map((s) => s.title)).toEqual(["b", "a"]);
    expect(moveSubtask(db, b.id, "up").map((s) => s.title)).toEqual(["b", "a"]); // 已到顶
  });
  it("无行抛 NotFoundError", () => {
    expect(() => moveSubtask(db, 999, "up")).toThrow(NotFoundError);
  });
});

describe("moveResource", () => {
  it("上移交换且不影响子任务排序", () => {
    const r1 = createResource(db, taskId, { title: "r1", url: "https://a" });
    createResource(db, taskId, { title: "r2", url: "https://b" });
    createSubtask(db, taskId, { title: "s" });
    const list = moveResource(db, r1.id, "up"); // 顶 no-op
    expect(list.map((r) => r.title)).toEqual(["r1", "r2"]);
    expect(moveResource(db, r1.id, "down").map((r) => r.title)).toEqual(["r2", "r1"]);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run tests/services-move.test.ts`
Expected: FAIL，`moveSubtask` 不存在。

- [ ] **Step 3: service 追加 move 函数**

`src/lib/services/subtasks.ts` 末尾追加：

```ts
/** 与相邻行交换 sortOrder；顶/底 no-op。返回该任务重排后的完整列表 */
export function moveSubtask(db: Db, id: number, direction: "up" | "down"): Subtask[] {
  const [row] = db.select().from(subtasks).where(eq(subtasks.id, id)).all();
  if (!row) throw new NotFoundError("子任务不存在");
  const all = db
    .select().from(subtasks)
    .where(eq(subtasks.taskId, row.taskId))
    .orderBy(subtasks.sortOrder, subtasks.id)
    .all();
  const idx = all.findIndex((s) => s.id === id);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= all.length) return all;
  const a = all[idx], b = all[swapIdx];
  db.update(subtasks).set({ sortOrder: b.sortOrder }).where(eq(subtasks.id, a.id)).run();
  db.update(subtasks).set({ sortOrder: a.sortOrder }).where(eq(subtasks.id, b.id)).run();
  return db
    .select().from(subtasks)
    .where(eq(subtasks.taskId, row.taskId))
    .orderBy(subtasks.sortOrder, subtasks.id)
    .all();
}
```

`src/lib/services/resources.ts` 末尾追加同构函数（`moveResource`，表/错误信息换成 resources/"资源不存在"，类型 `Resource[]`）。

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run tests/services-move.test.ts`
Expected: 4 passed（总 59）。

- [ ] **Step 5: 写 2 个 move route**

`src/app/api/subtasks/[id]/move/route.ts`：

```ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { moveSubtask } from "@/lib/services/subtasks";
import { apiError } from "@/lib/errors";

const moveSchema = z.object({ direction: z.enum(["up", "down"]) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { direction } = moveSchema.parse(await req.json());
    return NextResponse.json({ items: moveSubtask(getDb(), Number(id), direction) });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
```

`src/app/api/resources/[id]/move/route.ts`：同构（`moveResource`/资源错误信息）。

- [ ] **Step 6: 列表组件加 ↑↓ 按钮**

`SubtaskList.tsx`：在每行"笔记"按钮前加两个按钮（并为组件加 `moving` state 防抖）：

```tsx
// 行内（title span 之后）：
<button
  onClick={() => move(s.id, "up")}
  disabled={idx === 0 || moving}
  className="text-xs text-gray-300 hover:text-gray-600 disabled:opacity-30"
  title="上移"
>↑</button>
<button
  onClick={() => move(s.id, "down")}
  disabled={idx === items.length - 1 || moving}
  className="text-xs text-gray-300 hover:text-gray-600 disabled:opacity-30"
  title="下移"
>↓</button>
```

（`<li>` 内需拿到索引：`items.map((s, idx) => ...)`。）组件内追加：

```tsx
const [moving, setMoving] = useState(false);
async function move(id: number, direction: "up" | "down") {
  setMoving(true);
  try {
    const res = await api(`/api/subtasks/${id}/move`, {
      method: "POST",
      body: JSON.stringify({ direction }),
    });
    setItems((res as { items: Subtask[] }).items);
    router.refresh();
  } finally {
    setMoving(false);
  }
}
```

`ResourceList.tsx` 同构（api 路径 `/api/resources/...`，类型 `Resource[]`）。

- [ ] **Step 7: 构建 + 手动验收 + Commit**

Run: `npx vitest run`（59 全绿）+ `npm run build`；dev 后：子任务/资源上下移即时生效，顶/底按钮禁用，刷新页面顺序持久。

```bash
git add src/lib/services src/app/api src/components tests/services-move.test.ts
git commit -m "feat: 子任务与资源手动排序（上移下移）"
```

---

### Task 9: /tasks 分类与标签筛选 chips

**Files:**
- Modify: `src/app/(app)/tasks/page.tsx`

**Interfaces:**
- Consumes: `listTasks`（已支持 status/category/tag 过滤）
- Produces: 状态 tab 下方两行 chips：分类（来自全量任务聚合）+ 标签（同）；点击与状态 tab 组合筛选（URL 参数叠加）；激活 chip 高亮；"清除"入口

- [ ] **Step 1: 改造页面（完整代码）**

`src/app/(app)/tasks/page.tsx` 全文替换为：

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
  searchParams: Promise<{ status?: string; category?: string; tag?: string }>;
}) {
  const sp = await searchParams;
  const db = getDb();
  const counts = poolCounts(db);
  const active = sp.status && TASK_STATUSES.includes(sp.status as never) ? sp.status : undefined;
  const category = sp.category?.trim() || undefined;
  const tag = sp.tag?.trim() || undefined;
  const all = listTasks(db); // 聚合 chips 用全量
  const list = listTasks(db, { status: active, category, tag });

  const categories = [...new Set(all.map((t) => t.category).filter(Boolean))].sort();
  const tags = [...new Set(all.flatMap((t) => JSON.parse(t.tags) as string[]))].sort();

  const qs = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status: active, category, tag, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/tasks?${s}` : "/tasks";
  };

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">📚 学习池</h1>
        <NewTaskButton />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={qs({ status: undefined })}
          className={`rounded-full px-3 py-1 text-sm ${!active ? "bg-gray-900 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
          全部
        </Link>
        {TASK_STATUSES.map((s) => (
          <Link key={s} href={qs({ status: s })}
            className={`rounded-full px-3 py-1 text-sm ${active === s ? "bg-gray-900 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
            {STATUS_LABEL[s]} {counts[s]}
          </Link>
        ))}
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xs text-gray-400">分类</span>
          {categories.map((c) => (
            <Link key={c} href={qs({ category: category === c ? undefined : c })}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${category === c ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-600"}`}>
              {c}
            </Link>
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xs text-gray-400">标签</span>
          {tags.map((t) => (
            <Link key={t} href={qs({ tag: tag === t ? undefined : t })}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${tag === t ? "border-blue-600 bg-blue-600 text-white" : "border-gray-200 bg-white text-gray-600"}`}>
              #{t}
            </Link>
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <p className="py-16 text-center text-gray-400">没有符合当前筛选的任务</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => <TaskCard key={t.id} task={t} />)}
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 2: 构建 + 手动验收 + Commit**

Run: `npx vitest run`（59 保持全绿）+ `npm run build`；dev 后：有分类/标签的任务存在时 chips 出现；分类+状态+标签三者可组合筛选；再点激活 chip 取消该维；无标签任务时无标签行。

```bash
git add "src/app/(app)/tasks/page.tsx"
git commit -m "feat: 学习池分类与标签筛选 chips（可与状态组合）"
```

---

### Task 10: 客户端健壮性修缮（一波）

**Files:**
- Modify: `src/lib/validation.ts`、`src/lib/client.ts`、`src/components/{SubtaskList,ResourceList,EventTimeline,NewTaskButton,QuickMemo}.tsx`、`src/app/(app)/tasks/[id]/page.tsx`、`vitest.config.ts`（改名 `.mts`）

**Interfaces:**
- Consumes: 阶段 1/2 既有组件
- Produces: zod 中文报错全覆盖；乐观操作失败回滚+提示；触屏可达的常显操作按钮；弹层 Esc/a11y；详情页 `key={task.id}`；vitest 输出无 ESM 警告；client.ts headers 合并与 2xx 兜底；QuickMemo 错误红色

- [ ] **Step 1: validation.ts——给剩余无 message 的约束补中文**（逐处替换，保持行为不变）

| 位置 | 改为 |
|---|---|
| createTaskSchema.title `.max(200)` | `.max(200, "标题最长 200 字")` |
| createTaskSchema.tags 数组 `.max(10)` | `.max(10, "标签最多 10 个")` |
| tags 每项 `.max(30)` | `.max(30, "单个标签最长 30 字")` |
| updateTaskSchema.title/tags 同上 | 同 create 版 message |
| subtaskCreateSchema/UpdateSchema.title `.max(200)` | `.max(200, "标题最长 200 字")` |
| subtaskUpdateSchema.notes `.max(50_000)` | `.max(50_000, "笔记太长")` |
| resourceCreateSchema/UpdateSchema `.max(200)`/`.max(2000)`/`.max(1000)` | "标题最长 200 字"/"URL 最长 2000 字"/"备注最长 1000 字" |
| eventCreateSchema/UpdateSchema.durationMin `.int()` | `.int("时长必须为整数分钟")` |
| eventCreateSchema/UpdateSchema.durationMin `.min(0)` | 已有中文，保留 |
| eventCreateSchema/UpdateSchema.memo `.max(2000)` | `.max(2000, "memo 太长")` |
| timers startSchema 已有中文 | 不动 |

- [ ] **Step 2: client.ts 全文替换**

```ts
export async function api(path: string, init?: RequestInit): Promise<unknown> {
  const headers = { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) };
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(d.error ?? `请求失败 (${res.status})`);
  }
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}
```

- [ ] **Step 3: 乐观操作失败回滚与提示**

`SubtaskList.tsx`：`toggle` 改为失败恢复 + 行内错误：

```tsx
const [error, setError] = useState("");
async function toggle(s: Subtask) {
  const prev = items;
  setItems(items.map((i) => (i.id === s.id ? { ...i, done: s.done ? 0 : 1 } : i)));
  try {
    await api(`/api/subtasks/${s.id}`, { method: "PATCH", body: JSON.stringify({ done: !s.done }) });
    setError("");
    router.refresh();
  } catch (e) {
    setItems(prev); // 回滚
    setError((e as Error).message);
  }
}
async function remove(s: Subtask) {
  const prev = items;
  setItems(items.filter((i) => i.id !== s.id));
  try {
    await api(`/api/subtasks/${s.id}`, { method: "DELETE" });
    setError("");
    router.refresh();
  } catch (e) {
    setItems(prev);
    setError((e as Error).message);
  }
}
```

（`{error && <p className="text-sm text-red-600">{error}</p>}` 放到列表区块底部。）

`ResourceList.tsx` 的 `remove` 与 `EventTimeline.tsx` 的 `remove`：同款 prev/回滚/错误显示模式照改（EventTimeline 组件加 `const [error, setError] = useState("")` 并在区块底部显示）。

- [ ] **Step 4: 常显操作按钮（触屏可达）**

`SubtaskList.tsx`/`ResourceList.tsx`/`EventTimeline.tsx` 中所有 `className` 里的 `opacity-0 group-hover:opacity-100` 删除，按钮底色类改为 `text-gray-300 hover:text-gray-600`（保留 hover 变深；不再依赖鼠标 hover 才可见）。

- [ ] **Step 5: NewTaskButton——Esc 关闭 + dialog 语义**

组件内追加：

```tsx
useEffect(() => {
  if (!open) return;
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}, [open]);
```

（需 `import { useEffect } from "react"`。）弹层容器 div 加 `role="dialog" aria-modal="true" aria-label="新建学习任务"`；打开时 `setError("")`（`setOpen(true)` 处一并重置）。

- [ ] **Step 6: 详情页跨任务复用防护**

`src/app/(app)/tasks/[id]/page.tsx`：给三个编辑组件加稳定 key（只用 id，不含 updatedAt，避免重蹈草稿丢失）：

```tsx
<TaskBasicInfo key={`info-${detail.task.id}`} ... />
<NotesEditor key={`notes-${detail.task.id}`} ... />
<NotesEditor key={`q-${detail.task.id}`} ... />
<StartTimerButton key={`timer-${detail.task.id}`} ... />
```

- [ ] **Step 7: QuickMemo 错误红色**

`msg` state 改为 `{ text: string; ok: boolean }`：成功 `setMsg({ text: "已记录 ✓", ok: true })`，失败 `setMsg({ text: (e2 as Error).message, ok: false })`；渲染：

```tsx
{msg && <p className={`mt-2 text-xs ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.text}</p>}
```

- [ ] **Step 8: vitest 配置改名消警告**

```bash
git mv vitest.config.ts vitest.config.mts
```

Run: `npx vitest run 2>&1 | grep -c "CommonJS"` → Expected: 0（警告消失），59 全绿。

- [ ] **Step 9: 回归 + Commit**

Run: `npx vitest run`（59 全绿）+ `npm run build`；dev 冒烟：断网/停服状态点勾选/删除出现红色错误且 UI 回滚；Esc 关新建弹层；错误提示红色。

```bash
git add -A
git commit -m "fix: 客户端健壮性修缮（回滚/中文报错/常显按钮/Esc/key防复用/ESM警告）"
```

---

### Task 11: 收尾——README 更新与阶段 2 验收

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README"功能"小节更新**

把阶段 1 功能列表后追加：

```markdown
## 功能（阶段 2 新增）

- 首页热力图：52 周学习活动，五档强度，悬停查看当日分钟与 memo 数
- 正计时：任务页"开始学习"，全局单计时器，关浏览器继续走；停止时补 memo（超 8 小时须填实际时长），可放弃不计
- 一键复制：任务详情页 MD/JSON 两种格式复制全部数据（给 AI 回顾用）
- 问题汇总：/questions 聚合所有未完成任务的"？"，可一键复制全部；首页有 ❓ 卡片
- Memo 时间线：/memos 按日期范围查看全部学习记录
- 全局搜索：顶栏搜索任务/子任务/memo
- 手动排序：子任务与资源可上下移动
- 学习池筛选：分类与标签 chips，可与状态组合
```

- [ ] **Step 2: 全量回归**

Run: `npx vitest run`（59 全绿）+ `npm run build`
Expected: 全部通过。

- [ ] **Step 3: 手动验收清单（dev + 浏览器为主）**

1. 热力图：记一条 memo → 今天格子亮起；悬停 tooltip 内容正确；窄窗横向滚动初始在最右
2. 计时器：开始 → 首页跳秒 → 停止补 memo → 事件 timeline 出现（timer 来源）；再测放弃不计
3. 一键复制：MD 与 JSON 各复制一次粘贴核对（对照 spec §6.5 模板）
4. /questions：两个任务写"？"→ 聚合正确 + 复制全部；首页 ❓ 卡片计数/预览/链接
5. /memos：默认 7 天；改范围；按天分组与分钟小计
6. 搜索：任务标题/子任务/memo 三类命中；`%` 无通配
7. 排序：子任务与资源上下移持久
8. 筛选：分类×状态×标签组合；再点取消
9. 健壮性：停服后勾选/删除有红色错误且回滚；Esc 关弹层
10. 退出登录后 /questions、/memos、/search、/api/timer 均 307 跳登录

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: README 阶段2功能与验收说明"
```

---

## 计划自检记录（writing-plans Self-Review）

- **Spec 覆盖**：热力图→T1（§6.2 五档/纯memo/悬停/滚动）；计时器→T2-T3（§6.4 全局单例/关浏览器/8h/放弃）；一键复制→T4（§6.5 模板+JSON）；questions→T5（§6.1 聚合+复制全部）；memos→T6（§6.1 日期范围）；搜索→T7（§6.6 三域分组）；首页完整版→T1/T3/T5 组装；审查缺口：排序→T8、chips→T9；修缮→T10；README→T11。spec §11 阶段 2 行全部有任务对应。
- **类型一致性**：`DayActivity/activityLevel`（T1 定义，T1 组件消费）；`ActiveTimer`（T2 定义，T3 组件/API 消费）；`TaskDetailData`（T4 定义即消费）；`TaskQuestions`（T5）；`MemoItem`（T6）；`SearchHit/escapeLike`（T7）；`moveSubtask/moveResource` 返回完整列表（T8 API 与 UI 消费）。drizzle `.all()` 形态全程沿用。
- **占位符**：无 TBD；所有 handler/组件/测试给出完整代码；ResourceList 的 move 按钮与 moveResource service 标注"与 subtasks 同构"并附完整参照代码与替换对照（同阶段 1 已验证的模式）。
- **色板合规**：热力图五色与阈值在 Global Constraints 固定，来源为 dataviz validate_palette 实测通过值。



