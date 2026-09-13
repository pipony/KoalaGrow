import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { tasks, subtasks } from "@/db/schema";
import { eq } from "drizzle-orm";

function freshDb(): Db {
  // 每次全新临时库，自动跑迁移
  return createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
}

// 注：drizzle-orm 0.45 better-sqlite3 驱动的同步 API 是 .all()/.get()/.run()，
// 查询构建器本身不可迭代，因此对 brief 中的同步解包追加显式执行调用（语义等价）。
describe("db", () => {
  it("建库并写入/读出任务，默认值正确", () => {
    const db = freshDb();
    const now = new Date().toISOString();
    const [row] = db
      .insert(tasks)
      .values({ title: "MySQL InnoDB", createdAt: now, updatedAt: now })
      .returning()
      .all();
    expect(row.id).toBeGreaterThan(0);
    expect(row.title).toBe("MySQL InnoDB");
    expect(row.status).toBe("inbox");
    expect(row.progress).toBe(0);
    expect(JSON.parse(row.tags)).toEqual([]);
  });

  it("外键级联：删任务连带删子任务", () => {
    const db = freshDb();
    const now = new Date().toISOString();
    const [t] = db.insert(tasks).values({ title: "t", createdAt: now, updatedAt: now }).returning().all();
    db.insert(subtasks).values({ taskId: t.id, title: "s1" }).run();
    db.delete(tasks).where(eq(tasks.id, t.id)).run();
    const left = db.select().from(subtasks).where(eq(subtasks.taskId, t.id)).all();
    expect(left).toHaveLength(0);
  });
});
