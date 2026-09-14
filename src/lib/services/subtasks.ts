import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, subtasks, type Subtask } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

export function createSubtask(db: Db, taskId: number, input: { title: string }): Subtask {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).all();
  if (!task) throw new NotFoundError("任务不存在");
  const [{ next }] = db
    .select({ next: sql<number>`coalesce(max(${subtasks.sortOrder}), -1) + 1` })
    .from(subtasks)
    .where(eq(subtasks.taskId, taskId))
    .all();
  const [row] = db
    .insert(subtasks)
    .values({ taskId, title: input.title, sortOrder: Number(next) })
    .returning()
    .all();
  return row;
}

/** 批量创建子任务：按传入顺序接续排序；titles 去空白行后为空则返回 []（调用方不刷新） */
export function createSubtasks(db: Db, taskId: number, titles: string[]): Subtask[] {
  const clean = titles.map((t) => t.trim()).filter(Boolean);
  if (clean.length === 0) return [];
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).all();
  if (!task) throw new NotFoundError("任务不存在");
  const [{ next }] = db
    .select({ next: sql<number>`coalesce(max(${subtasks.sortOrder}), -1) + 1` })
    .from(subtasks)
    .where(eq(subtasks.taskId, taskId))
    .all();
  return db
    .insert(subtasks)
    .values(clean.map((title, i) => ({ taskId, title, sortOrder: Number(next) + i })))
    .returning()
    .all();
}

export function updateSubtask(
  db: Db,
  id: number,
  patch: { title?: string; done?: boolean; notes?: string },
): Subtask {
  const values: Partial<Subtask> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.done !== undefined) values.done = patch.done ? 1 : 0;
  if (patch.notes !== undefined) values.notes = patch.notes;
  if (Object.keys(values).length === 0) {
    const [row] = db.select().from(subtasks).where(eq(subtasks.id, id)).all();
    if (!row) throw new NotFoundError("子任务不存在");
    return row;
  }
  const [row] = db.update(subtasks).set(values).where(eq(subtasks.id, id)).returning().all();
  if (!row) throw new NotFoundError("子任务不存在");
  return row;
}

export function deleteSubtask(db: Db, id: number): void {
  const [row] = db.delete(subtasks).where(eq(subtasks.id, id)).returning().all();
  if (!row) throw new NotFoundError("子任务不存在");
}

/** 与相邻行交换 sortOrder；顶/底 no-op。返回该任务重排后的完整列表 */
export function moveSubtask(db: Db, id: number, direction: "up" | "down"): Subtask[] {
  const [row] = db.select().from(subtasks).where(eq(subtasks.id, id)).all();
  if (!row) throw new NotFoundError("子任务不存在");
  const all = db
    .select().from(subtasks)
    .where(eq(subtasks.taskId, row.taskId))
    .orderBy(subtasks.sortOrder, subtasks.id)
    .all();
  const idx = all.findIndex((s) => s.id === id);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= all.length) return all;
  const a = all[idx], b = all[swapIdx];
  // 事务：两次 UPDATE 原子交换，避免中途失败导致 sortOrder 冲突/错位
  db.transaction((tx) => {
    tx.update(subtasks).set({ sortOrder: b.sortOrder }).where(eq(subtasks.id, a.id)).run();
    tx.update(subtasks).set({ sortOrder: a.sortOrder }).where(eq(subtasks.id, b.id)).run();
  });
  return db
    .select().from(subtasks)
    .where(eq(subtasks.taskId, row.taskId))
    .orderBy(subtasks.sortOrder, subtasks.id)
    .all();
}
