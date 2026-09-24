import { and, desc, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks } from "@/db/schema";
import { splitQuestions, joinQuestions } from "@/lib/questions";

export type TaskQuestions = {
  taskId: number;
  title: string;
  questions: string; // 未解决行 join（展示/复制用）
  raw: string; // 原始含 [x] 标记（汇总页改写用）
  updatedAt: string; // 供汇总页 PATCH 乐观锁
};

/** 未完成任务的非空"？"卡壳区（questions 只含未解决行），updatedAt 倒序 */
export function openQuestions(db: Db): TaskQuestions[] {
  const rows = db
    .select({ taskId: tasks.id, title: tasks.title, raw: tasks.questions, updatedAt: tasks.updatedAt })
    .from(tasks)
    .where(and(ne(tasks.status, "completed"), ne(tasks.questions, "")))
    .orderBy(desc(tasks.updatedAt))
    .all();
  return rows
    .map((r) => ({ ...r, questions: joinQuestions(splitQuestions(r.raw).filter((l) => !l.resolved)) }))
    .filter((r) => r.questions !== "");
}
