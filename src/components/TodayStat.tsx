"use client";

import { useEffect, useState } from "react";
import type { ActiveTimer } from "@/lib/services/timers";

// spec §6.2：大数字含进行中计时实时累加（今日已记录分钟 + 当前计时已进行分钟）
export default function TodayStat({ minutes, timer }: { minutes: number; timer: ActiveTimer }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!timer) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [timer]);

  const liveMin = timer ? Math.floor((now - new Date(timer.startedAt).getTime()) / 60_000) : 0;
  const total = minutes + liveMin;

  return (
    <section className="rounded-2xl bg-white p-8 text-center shadow-sm">
      <div className="text-5xl font-bold text-gray-800">
        {total}
        <span className="ml-1 text-lg font-normal text-gray-500">min</span>
      </div>
      <div className="mt-1 text-sm text-gray-500">
        今日学习{timer ? "（含计时中）" : ""}
      </div>
    </section>
  );
}
