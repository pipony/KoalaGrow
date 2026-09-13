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
  it("刚开始就停止 → elapsed 取整下限 1 分钟", () => {
    seedTimer(db, taskId, new Date().toISOString());
    const { event } = stopTimer(db, {});
    expect(event.durationMin).toBe(1);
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
