import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask, updateTask } from "@/lib/services/tasks";
import { openQuestions } from "@/lib/services/questions";

let db: Db;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
});

describe("openQuestions", () => {
  it("只取未完成且 questions 非空的任务", () => {
    const a = createTask(db, { title: "a" });
    const b = createTask(db, { title: "b" });
    const c = createTask(db, { title: "c" });
    updateTask(db, a.id, { questions: "Q-a", updatedAt: a.updatedAt });
    updateTask(db, b.id, { questions: "Q-b", status: "completed", updatedAt: b.updatedAt });
    // c：questions 为空
    const list = openQuestions(db);
    expect(list.map((q) => q.title)).toEqual(["a"]);
    expect(list[0].questions).toBe("Q-a");
    expect(list.find((q) => q.title === c.title)).toBeUndefined(); // c 无 questions，不在列表中
  });
});
