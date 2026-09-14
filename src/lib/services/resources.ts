import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, resources, type Resource } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

export function createResource(
  db: Db,
  taskId: number,
  input: { title: string; url: string; note?: string },
): Resource {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).all();
  if (!task) throw new NotFoundError("任务不存在");
  const [{ next }] = db
    .select({ next: sql<number>`coalesce(max(${resources.sortOrder}), -1) + 1` })
    .from(resources)
    .where(eq(resources.taskId, taskId))
    .all();
  const [row] = db
    .insert(resources)
    .values({ taskId, title: input.title, url: input.url, note: input.note ?? "", sortOrder: Number(next) })
    .returning()
    .all();
  return row;
}

export function updateResource(
  db: Db,
  id: number,
  patch: { title?: string; url?: string; note?: string },
): Resource {
  const values: Partial<Resource> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.url !== undefined) values.url = patch.url;
  if (patch.note !== undefined) values.note = patch.note;
  if (Object.keys(values).length === 0) {
    const [row] = db.select().from(resources).where(eq(resources.id, id)).all();
    if (!row) throw new NotFoundError("资源不存在");
    return row;
  }
  const [row] = db.update(resources).set(values).where(eq(resources.id, id)).returning().all();
  if (!row) throw new NotFoundError("资源不存在");
  return row;
}

export function deleteResource(db: Db, id: number): void {
  const [row] = db.delete(resources).where(eq(resources.id, id)).returning().all();
  if (!row) throw new NotFoundError("资源不存在");
}

/** 与相邻行交换 sortOrder；顶/底 no-op。返回该任务重排后的完整列表 */
export function moveResource(db: Db, id: number, direction: "up" | "down"): Resource[] {
  const [row] = db.select().from(resources).where(eq(resources.id, id)).all();
  if (!row) throw new NotFoundError("资源不存在");
  const all = db
    .select().from(resources)
    .where(eq(resources.taskId, row.taskId))
    .orderBy(resources.sortOrder, resources.id)
    .all();
  const idx = all.findIndex((r) => r.id === id);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= all.length) return all;
  const a = all[idx], b = all[swapIdx];
  // 事务：两次 UPDATE 原子交换，避免中途失败导致 sortOrder 冲突/错位
  db.transaction((tx) => {
    tx.update(resources).set({ sortOrder: b.sortOrder }).where(eq(resources.id, a.id)).run();
    tx.update(resources).set({ sortOrder: a.sortOrder }).where(eq(resources.id, b.id)).run();
  });
  return db
    .select().from(resources)
    .where(eq(resources.taskId, row.taskId))
    .orderBy(resources.sortOrder, resources.id)
    .all();
}
