import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, learningEvents, type LearningEvent } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

export function createEvent(
  db: Db,
  taskId: number,
  input: { eventDate: string; durationMin?: number | null; memo?: string | null },
): LearningEvent {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).all();
  if (!task) throw new NotFoundError("任务不存在");
  const [row] = db
    .insert(learningEvents)
    .values({
      taskId,
      eventDate: input.eventDate,
      durationMin: input.durationMin ?? null,
      memo: input.memo ?? null,
      source: "manual",
      createdAt: new Date().toISOString(),
    })
    .returning()
    .all();
  return row;
}

export function updateEvent(
  db: Db,
  id: number,
  patch: { eventDate?: string; durationMin?: number | null; memo?: string | null },
): LearningEvent {
  const values: Partial<LearningEvent> = {};
  if (patch.eventDate !== undefined) values.eventDate = patch.eventDate;
  if (patch.durationMin !== undefined) values.durationMin = patch.durationMin ?? null;
  if (patch.memo !== undefined) values.memo = patch.memo ?? null;
  if (Object.keys(values).length === 0) {
    const [row] = db.select().from(learningEvents).where(eq(learningEvents.id, id)).all();
    if (!row) throw new NotFoundError("学习事件不存在");
    return row;
  }
  const [row] = db.update(learningEvents).set(values).where(eq(learningEvents.id, id)).returning().all();
  if (!row) throw new NotFoundError("学习事件不存在");
  return row;
}

export function deleteEvent(db: Db, id: number): void {
  const [row] = db.delete(learningEvents).where(eq(learningEvents.id, id)).returning().all();
  if (!row) throw new NotFoundError("学习事件不存在");
}
