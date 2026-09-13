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
