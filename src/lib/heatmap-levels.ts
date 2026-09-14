export type DayActivity = {
  date: string;
  minutes: number;
  eventCount: number;
  memoCount: number;
};

/** 0/1–15/16–30/31–60/61+ 分钟五档；纯 memo（0 分钟有事件）日=1 档 */
export function activityLevel(day: DayActivity): 0 | 1 | 2 | 3 | 4 {
  if (day.eventCount === 0) return 0;
  if (day.minutes <= 15) return 1;
  if (day.minutes <= 30) return 2;
  if (day.minutes <= 60) return 3;
  return 4;
}
