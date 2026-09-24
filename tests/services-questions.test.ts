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

  it("已解决行（[x] 前缀）从 questions 中滤掉，raw 保留原文", () => {
    const a = createTask(db, { title: "a" });
    updateTask(db, a.id, { questions: "[x] solved\nopen1\nopen2", updatedAt: a.updatedAt });
    const [item] = openQuestions(db);
    expect(item.questions).toBe("open1\nopen2"); // 展示/复制只见未解决
    expect(item.raw).toBe("[x] solved\nopen1\nopen2"); // 交互改写需保留已解决行
  });

  it("全部行已解决的任务不出现在列表中", () => {
    const a = createTask(db, { title: "a" });
    const b = createTask(db, { title: "b" });
    updateTask(db, a.id, { questions: "[x] only-solved", updatedAt: a.updatedAt });
    updateTask(db, b.id, { questions: "open", updatedAt: b.updatedAt });
    const list = openQuestions(db);
    expect(list.map((q) => q.title)).toEqual(["b"]);
  });

  it("返回任务 updatedAt 供汇总页 PATCH 乐观锁", () => {
    const a = createTask(db, { title: "a" });
    const updated = updateTask(db, a.id, { questions: "Q-a", updatedAt: a.updatedAt });
    const [item] = openQuestions(db);
    expect(item.updatedAt).toBe(updated.updatedAt);
  });
});
