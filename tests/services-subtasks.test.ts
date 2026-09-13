import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createSubtask, createSubtasks } from "@/lib/services/subtasks";
import { NotFoundError } from "@/lib/errors";

let db: Db;
let taskId: number;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
  taskId = createTask(db, { title: "t" }).id;
});

describe("createSubtasks 批量创建", () => {
  it("已有 1 个 sortOrder 0 后导入 3 个，sortOrder 连续接续为 1,2,3", () => {
    createSubtask(db, taskId, { title: "first" });
    const rows = createSubtasks(db, taskId, ["a", "b", "c"]);
    expect(rows.map((r) => r.title)).toEqual(["a", "b", "c"]);
    expect(rows.map((r) => r.sortOrder)).toEqual([1, 2, 3]);
  });

  it("空白行被过滤：[a, 空白, b] → 2 个且标题去空白", () => {
    const rows = createSubtasks(db, taskId, ["a", "  ", " b "]);
    expect(rows.map((r) => r.title)).toEqual(["a", "b"]);
  });

  it("空数组或全空白返回 []（调用方不刷新）", () => {
    expect(createSubtasks(db, taskId, [])).toEqual([]);
    expect(createSubtasks(db, taskId, ["   ", "\t", ""])).toEqual([]);
  });

  it("任务不存在抛 NotFoundError", () => {
    expect(() => createSubtasks(db, 999, ["a"])).toThrow(NotFoundError);
  });
});
