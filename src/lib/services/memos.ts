import { and, desc, gte, lte, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, learningEvents } from "@/db/schema";

export type MemoItem = {
  id: number;
  eventDate: string;
  durationMin: number | null;
  memo: string | null;
  taskTitle: string;
};

/** [from, to] 闭区间内全部学习事件（含无 memo），日期倒序、同日新纪录在前 */
export function memosInRange(db: Db, from: string, to: string): MemoItem[] {
  return db
    .select({
      id: learningEvents.id,
      eventDate: learningEvents.eventDate,
      durationMin: learningEvents.durationMin,
      memo: learningEvents.memo,
      taskTitle: tasks.title,
    })
    .from(learningEvents)
    .innerJoin(tasks, eq(learningEvents.taskId, tasks.id))
    .where(and(gte(learningEvents.eventDate, from), lte(learningEvents.eventDate, to)))
    .orderBy(desc(learningEvents.eventDate), desc(learningEvents.id))
    .all();
}
