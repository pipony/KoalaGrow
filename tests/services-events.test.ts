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

  it("空 PATCH 幂等返回当前行；无该行抛 NotFoundError", () => {
    const e = createEvent(db, taskId, { eventDate: "2026-09-02", durationMin: 25, memo: "原" });
    const e2 = updateEvent(db, e.id, {});
    expect(e2.id).toBe(e.id);
    expect(e2.eventDate).toBe("2026-09-02");
    expect(e2.durationMin).toBe(25);
    expect(e2.memo).toBe("原");
    deleteEvent(db, e.id);
    expect(() => updateEvent(db, e.id, {})).toThrow(NotFoundError);
  });

  it("任务不存在抛 NotFoundError", () => {
    expect(() => createEvent(db, 999, { eventDate: "2026-09-01" })).toThrow(NotFoundError);
  });
});
