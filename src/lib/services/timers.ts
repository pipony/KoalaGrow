import { eq } from "drizzle-orm";
import { format } from "date-fns";
import type { Db } from "@/db";
import { tasks, timers, learningEvents, type LearningEvent } from "@/db/schema";
import { NotFoundError, ConflictError } from "@/lib/errors";

export type ActiveTimer = { taskId: number; taskTitle: string; startedAt: string } | null;

export function getActiveTimer(db: Db): ActiveTimer {
  const [row] = db
    .select({ taskId: timers.taskId, startedAt: timers.startedAt, taskTitle: tasks.title })
    .from(timers)
    .innerJoin(tasks, eq(timers.taskId, tasks.id))
    .where(eq(timers.id, 1))
    .all();
  return row ?? null;
}

export function startTimer(db: Db, taskId: number): ActiveTimer {
  const [task] = db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).all();
  if (!task) throw new NotFoundError("任务不存在");
  if (getActiveTimer(db)) throw new ConflictError("已有进行中的计时，请先停止或取消");
  db.insert(timers).values({ id: 1, taskId, startedAt: new Date().toISOString() }).run();
  return getActiveTimer(db);
}

export function stopTimer(
  db: Db,
  opts: { memo?: string | null; durationMin?: number | null },
): { event: LearningEvent } {
  const active = getActiveTimer(db);
  if (!active) throw new NotFoundError("没有进行中的计时");
  const elapsedMinRaw = (Date.now() - new Date(active.startedAt).getTime()) / 60_000;
  const elapsedMin = Math.max(1, Math.round(elapsedMinRaw));
  const duration = opts.durationMin ?? elapsedMin;
  // 安全阀按真实 elapsed 判定：四舍五入后 480.05min 会变 480 绕过阈值（>480 即拦，时长显示仍取整）
  if (opts.durationMin == null && elapsedMinRaw > 480) {
    throw new ConflictError("计时超过 8 小时，请填写实际时长后停止");
  }
  // 事务：insert 学习事件 + 删除计时行原子生效，避免中途失败出现"已记事件但计时仍在"
  const event = db.transaction((tx) => {
    const [event] = tx
      .insert(learningEvents)
      .values({
        taskId: active.taskId,
        eventDate: format(new Date(), "yyyy-MM-dd"), // 服务器本地日期（README 注明 Asia/Shanghai）
        durationMin: duration,
        memo: opts.memo ?? null,
        source: "timer",
        createdAt: new Date().toISOString(),
      })
      .returning()
      .all();
    tx.delete(timers).where(eq(timers.id, 1)).run();
    return event;
  });
  return { event };
}

export function cancelTimer(db: Db): void {
  const [row] = db.delete(timers).where(eq(timers.id, 1)).returning().all();
  if (!row) throw new NotFoundError("没有进行中的计时");
}
