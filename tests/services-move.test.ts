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
    expect(a.title).toBe("a");
    expect(b.title).toBe("b");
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
