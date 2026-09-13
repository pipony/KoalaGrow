import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask, updateTask } from "@/lib/services/tasks";
import { createSubtask } from "@/lib/services/subtasks";
import { createEvent } from "@/lib/services/events";
import { searchAll, escapeLike } from "@/lib/services/search";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  // 适配：createTask 不收 notes，用 updateTask 补笔记（updatedAt 为并发令牌）
  const t = createTask(db, { title: "MySQL InnoDB" });
  updateTask(db, t.id, { notes: "Buffer Pool 笔记", updatedAt: t.updatedAt });
  taskId = t.id;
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
  it("空查询与无命中返回空组", () => {
    expect(searchAll(db, "")).toEqual({ tasks: [], subtasks: [], memos: [] });
  });
  it("% 不当通配符", () => {
    expect(searchAll(db, "%").tasks).toHaveLength(0);
  });
});
