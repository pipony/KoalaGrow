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

  it("空 PATCH 返回当前行且不报错", () => {
    const s1 = createSubtask(db, taskId, { title: "s1" });
    const row = updateSubtask(db, s1.id, {});
    expect(row.id).toBe(s1.id);
    expect(row.title).toBe("s1");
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

  it("空 PATCH 返回当前行且不报错", () => {
    const r = createResource(db, taskId, { title: "官方文档", url: "https://dev.mysql.com" });
    const row = updateResource(db, r.id, {});
    expect(row.id).toBe(r.id);
    expect(row.title).toBe("官方文档");
  });
});
