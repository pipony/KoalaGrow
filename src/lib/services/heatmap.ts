import { and, gte, sql } from "drizzle-orm";
import { format } from "date-fns";
import type { Db } from "@/db";
import { learningEvents } from "@/db/schema";
import type { DayActivity } from "@/lib/heatmap-levels";

// 纯逻辑已迁 @/lib/heatmap-levels（client 组件可直引、不拖入 drizzle）；此处 re-export 保既有导入方不破
export { activityLevel } from "@/lib/heatmap-levels";
export type { DayActivity } from "@/lib/heatmap-levels";

/** [endDate - weeks*7 + 1, endDate] 每天的学习聚合，缺数补零（连续日历） */
export function heatmapDays(db: Db, endDate: string, weeks = 52): DayActivity[] {
  const end = new Date(`${endDate}T00:00:00`);
  const start = new Date(end);
  start.setDate(start.getDate() - weeks * 7 + 1);
  const startStr = format(start, "yyyy-MM-dd");

  const rows = db
    .select({
      date: learningEvents.eventDate,
      minutes: sql<number>`coalesce(sum(${learningEvents.durationMin}), 0)`,
      eventCount: sql<number>`count(*)`,
      memoCount: sql<number>`count(${learningEvents.memo})`,
    })
    .from(learningEvents)
    .where(and(gte(learningEvents.eventDate, startStr), sql`${learningEvents.eventDate} <= ${endDate}`))
    .groupBy(learningEvents.eventDate)
    .all();
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const days: DayActivity[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const ds = format(d, "yyyy-MM-dd");
    const r = byDate.get(ds);
    days.push({
      date: ds,
      minutes: Number(r?.minutes ?? 0),
      eventCount: Number(r?.eventCount ?? 0),
      memoCount: Number(r?.memoCount ?? 0),
    });
  }
  return days;
}
