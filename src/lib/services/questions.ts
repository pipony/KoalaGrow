import { and, desc, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks } from "@/db/schema";

export type TaskQuestions = { taskId: number; title: string; questions: string };

/** 未完成任务的非空"？"卡壳区，updatedAt 倒序 */
export function openQuestions(db: Db): TaskQuestions[] {
  return db
    .select({ taskId: tasks.id, title: tasks.title, questions: tasks.questions })
    .from(tasks)
    .where(and(ne(tasks.status, "completed"), ne(tasks.questions, "")))
    .orderBy(desc(tasks.updatedAt))
    .all();
}
