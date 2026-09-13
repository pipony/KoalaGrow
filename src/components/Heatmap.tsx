"use client";

import { useEffect, useRef, useState } from "react";
import { activityLevel, type DayActivity } from "@/lib/services/heatmap";

// 温暖橙主题五档色板：0 档为空态浅灰底，1-4 档橙色渐深
// 已过 dataviz 校验（相邻档 ΔE≥12 CVD/15.5 常规、亮度单调），勿随意改值
const LEVEL_COLORS = ["#f3f4f6", "#fed7aa", "#f97316", "#c2410c", "#7c2d12"] as const;

function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00`).getDay(); // 0=周日
}

export default function Heatmap({ days }: { days: DayActivity[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; day: DayActivity } | null>(null);

  // 默认滚到最右（最新一周）；窄屏自然横向滚动 ≈ 手机看最近几周
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  // 按周分列：第一列从区间首日所在周开始，末尾补齐到周六
  const columns: (DayActivity | null)[][] = [];
  let col: (DayActivity | null)[] = new Array(weekdayOf(days[0].date)).fill(null);
  for (const d of days) {
    col.push(d);
    if (col.length === 7) {
      columns.push(col);
      col = [];
    }
  }
  if (col.length) {
    while (col.length < 7) col.push(null);
    columns.push(col);
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="mb-1 font-semibold">🔥 学习活动</h2>
      <p className="mb-2 text-xs text-gray-500">每格 = 一天，颜色越深 = 当天学习分钟越多（纯打卡也算）；悬停查看当日明细</p>
      <div
        ref={scroller}
        className="overflow-x-auto pb-1"
        onMouseLeave={() => setTip(null)}
        role="img"
        aria-label={`过去一年学习热力图，共 ${days.reduce((s, d) => s + d.eventCount, 0)} 条学习记录`}
      >
        <div className="relative inline-flex gap-[2px]">
          {columns.map((week, wi) => {
            const firstDay = week.find(Boolean);
            const monthStart =
              firstDay && (wi === 0 || Number(firstDay.date.slice(5, 7)) !== Number(columns[wi - 1].find(Boolean)!.date.slice(5, 7)));
            return (
              <div key={wi} className="flex flex-col gap-[2px]">
                <span className="h-4 text-[10px] leading-4 text-gray-500">
                  {monthStart ? `${Number(firstDay!.date.slice(5, 7))}月` : ""}
                </span>
                {week.map((d, di) => (
                  <div
                    key={di}
                    className="h-3 w-3 rounded-[2px]"
                    style={{ backgroundColor: d ? LEVEL_COLORS[activityLevel(d)] : "transparent" }}
                    onMouseEnter={(e) =>
                      d &&
                      setTip({
                        x: e.currentTarget.getBoundingClientRect().left,
                        y: e.currentTarget.getBoundingClientRect().top,
                        day: d,
                      })
                    }
                  />
                ))}
              </div>
            );
          })}
          {tip && (
            <div
              className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-full rounded-md bg-orange-700 px-2 py-1 text-xs whitespace-nowrap text-white shadow"
              style={{ left: tip.x + 6, top: tip.y - 4 }}
            >
              {tip.day.date} · {tip.day.minutes} 分钟 · {tip.day.memoCount} 条 memo
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1 text-xs text-gray-500">
        <span>少</span>
        {LEVEL_COLORS.map((c) => (
          <span key={c} className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: c }} />
        ))}
        <span>多</span>
      </div>
    </section>
  );
}
