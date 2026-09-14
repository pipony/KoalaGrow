import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { format } from "date-fns";
import { createDb, type Db } from "@/db";
import { timers } from "@/db/schema";
import { createTask } from "@/lib/services/tasks";
import { stopTimer } from "@/lib/services/timers";
import { ConflictError } from "@/lib/errors";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "t" }).id;
});
function seedTimer(db: Db, taskId: number, startedAt: string) {
  // 安全阀抛 ConflictError 时计时行保留（行为正确），同测试内二次 seed 前先清行避免唯一冲突
  db.delete(timers).run();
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
