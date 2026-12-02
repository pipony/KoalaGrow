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
  setTaskStarred,
  sortTasksForPool,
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
  it("乐观锁：updatedAt 过期抛 ConflictError", async () => {
    const t = createTask(db, { title: "t" });
    // 确保首次 update 的 updatedAt 严格大于 t.updatedAt（毫秒粒度时钟，避免同毫秒 flake）
    await new Promise((r) => setTimeout(r, 5));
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

  it("pending_archiving 可设置且不写 completedAt（完成前的归档过渡态）", () => {
    const t = createTask(db, { title: "t", status: "in_progress" });
    const u = updateTask(db, t.id, { status: "pending_archiving", updatedAt: t.updatedAt });
    expect(u.status).toBe("pending_archiving");
    expect(u.completedAt).toBeNull();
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
    // 注：drizzle 0.45 better-sqlite3 查询构建器不可同步解包，插入链需显式 .run()（语义等价）
    db.insert(learningEvents).values([
      { taskId: a.id, eventDate: "2026-09-01", durationMin: 45, memo: "Buffer Pool", createdAt: now },
      { taskId: a.id, eventDate: "2026-09-03", durationMin: 30, memo: "LRU", createdAt: now },
      { taskId: b.id, eventDate: "2026-09-03", durationMin: null, memo: "打卡", createdAt: now },
    ]).run();

    const all = listTasks(db);
    const sa = all.find((t) => t.id === a.id)!;
    expect(sa.days).toBe(2);
    expect(sa.totalMinutes).toBe(75);
    expect(sa.lastEventDate).toBe("2026-09-03");

    expect(listTasks(db, { status: "in_progress" }).map((t) => t.title)).toEqual(["b"]);
    expect(listTasks(db, { tag: "db" }).map((t) => t.title)).toEqual(["a"]);
  });

  it("tag 含 LIKE 元字符时精确匹配（escapeLike 统一）", () => {
    const a = createTask(db, { title: "a", tags: ["100%"] });
    createTask(db, { title: "b", tags: ["100x"] });
    const list = listTasks(db, { tag: "100%" });
    expect(list.map((t) => t.title)).toEqual(["a"]); // 修复前 % 作通配符会同时命中 b
    expect(list[0].id).toBe(a.id);
  });
});

describe("setTaskStarred", () => {
  it("置位/复位星标，且不推动 updatedAt（不打扰乐观锁）", async () => {
    const t = createTask(db, { title: "t" });
    await new Promise((r) => setTimeout(r, 5)); // 隔开毫秒时钟，确保能观测到 updatedAt 变化
    const s = setTaskStarred(db, t.id, true);
    expect(s.starred).toBe(1);
    expect(s.updatedAt).toBe(t.updatedAt); // 星标不触发乐观锁推进
    const u = setTaskStarred(db, t.id, false);
    expect(u.starred).toBe(0);
    expect(u.updatedAt).toBe(t.updatedAt);
  });

  it("任务不存在抛 NotFoundError", () => {
    expect(() => setTaskStarred(db, 999, true)).toThrow(NotFoundError);
  });
});

describe("sortTasksForPool", () => {
  it("学习池默认排序：In progress → Pending Archiving → Planned → Inbox → Paused → Completed", () => {
    const mk = (status: string, updatedAt: string) => ({ id: status + updatedAt, status, updatedAt });
    const sorted = sortTasksForPool([
      mk("completed", "2026-01-01T00:00:00.000Z"),
      mk("inbox", "2026-01-01T00:00:00.000Z"),
      mk("paused", "2026-01-01T00:00:00.000Z"),
      mk("pending_archiving", "2026-01-01T00:00:00.000Z"),
      mk("in_progress", "2026-01-01T00:00:00.000Z"),
      mk("planned", "2026-01-01T00:00:00.000Z"),
    ]);
    expect(sorted.map((t) => t.status)).toEqual([
      "in_progress",
      "pending_archiving",
      "planned",
      "inbox",
      "paused",
      "completed",
    ]);
  });

  it("同状态内 updatedAt 新在前", () => {
    const sorted = sortTasksForPool([
      { status: "in_progress", updatedAt: "2026-01-01T00:00:00.000Z" },
      { status: "in_progress", updatedAt: "2026-02-01T00:00:00.000Z" },
    ]);
    expect(sorted[0].updatedAt).toBe("2026-02-01T00:00:00.000Z");
  });

  it("未知状态垫底不丢弃，状态跨越时仍保持组序", () => {
    const sorted = sortTasksForPool([
      { status: "weird", updatedAt: "2026-03-01T00:00:00.000Z" },
      { status: "completed", updatedAt: "2026-01-01T00:00:00.000Z" },
    ]);
    expect(sorted.map((t) => t.status)).toEqual(["completed", "weird"]);
  });
});

describe("getTaskDetail / deleteTask", () => {
  it("聚合返回与级联删除", () => {
    const t = createTask(db, { title: "a" });
    db.insert(learningEvents).values([
      { taskId: t.id, eventDate: "2026-09-01", durationMin: 10, createdAt: new Date().toISOString() },
      { taskId: t.id, eventDate: "2026-09-02", durationMin: 20, createdAt: new Date().toISOString() },
    ]).run();
    const d = getTaskDetail(db, t.id);
    expect(d.days).toBe(2);
    expect(d.events).toHaveLength(2);

    deleteTask(db, t.id);
    expect(() => getTaskDetail(db, t.id)).toThrow(NotFoundError);
    expect(listTasks(db)).toHaveLength(0);
  });
});
