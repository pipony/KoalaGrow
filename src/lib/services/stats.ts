import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, learningEvents, type LearningEvent } from "@/db/schema";
import { TASK_STATUSES, type TaskStatus } from "@/lib/validation";
import { listTasks, type TaskWithStats } from "@/lib/services/tasks";

export function todayStats(
  db: Db,
  today: string,
): { minutes: number; events: (LearningEvent & { taskTitle: string })[] } {
  const events = db
    .select({ event: learningEvents, taskTitle: tasks.title })
    .from(learningEvents)
    .innerJoin(tasks, eq(learningEvents.taskId, tasks.id))
    .where(eq(learningEvents.eventDate, today))
    .orderBy(desc(learningEvents.id))
    .all()
    .map((r) => ({ ...r.event, taskTitle: r.taskTitle }));
  const minutes = events.reduce((s, e) => s + (e.durationMin ?? 0), 0);
  return { minutes, events };
}

export function poolCounts(db: Db): Record<TaskStatus, number> {
  const counts = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as Record<TaskStatus, number>;
  const rows = db
    .select({ status: tasks.status, n: sql<number>`count(*)` })
    .from(tasks)
    .groupBy(tasks.status)
    .all();
  for (const r of rows) counts[r.status as TaskStatus] = Number(r.n);
  return counts;
}

export function continueLearning(db: Db, limit = 3): TaskWithStats[] {
  return listTasks(db, { status: "in_progress" })
    .sort((a, b) => {
      const byStar = b.starred - a.starred; // 星标置顶（超额也不被挤出 limit）
      if (byStar !== 0) return byStar;
      return (b.lastEventDate ?? b.updatedAt).localeCompare(a.lastEventDate ?? a.updatedAt);
    })
    .slice(0, limit);
}
