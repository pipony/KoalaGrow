import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask, setTaskStarred } from "@/lib/services/tasks";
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

  it("星标任务置顶，其余按最近学习排；取消星标后回到时间序", () => {
    const a = createTask(db, { title: "a", status: "in_progress" });
    const b = createTask(db, { title: "b", status: "in_progress" });
    const c = createTask(db, { title: "c", status: "in_progress" });
    createEvent(db, a.id, { eventDate: "2026-09-10" });
    createEvent(db, b.id, { eventDate: "2026-09-12" });
    createEvent(db, c.id, { eventDate: "2026-09-11" });
    setTaskStarred(db, a.id, true);
    expect(continueLearning(db, 3).map((t) => t.title)).toEqual(["a", "b", "c"]);
    setTaskStarred(db, a.id, false);
    expect(continueLearning(db, 3).map((t) => t.title)).toEqual(["b", "c", "a"]);
  });

  it("超额时星标任务不被挤出 limit", () => {
    const a = createTask(db, { title: "a", status: "in_progress" });
    const b = createTask(db, { title: "b", status: "in_progress" });
    const c = createTask(db, { title: "c", status: "in_progress" });
    createEvent(db, a.id, { eventDate: "2026-09-10" });
    createEvent(db, b.id, { eventDate: "2026-09-12" });
    createEvent(db, c.id, { eventDate: "2026-09-11" });
    setTaskStarred(db, a.id, true);
    expect(continueLearning(db, 2).map((t) => t.title)).toEqual(["a", "b"]);
  });
});
