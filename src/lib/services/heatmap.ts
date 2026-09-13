import { and, gte, sql } from "drizzle-orm";
import { format } from "date-fns";
import type { Db } from "@/db";
import { learningEvents } from "@/db/schema";

export type DayActivity = {
  date: string;
  minutes: number;
  eventCount: number;
  memoCount: number;
};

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

/** 0/1–15/16–30/31–60/61+ 分钟五档；纯 memo（0 分钟有事件）日=1 档 */
export function activityLevel(day: DayActivity): 0 | 1 | 2 | 3 | 4 {
  if (day.eventCount === 0) return 0;
  if (day.minutes <= 15) return 1;
  if (day.minutes <= 30) return 2;
  if (day.minutes <= 60) return 3;
  return 4;
}
