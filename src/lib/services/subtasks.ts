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
