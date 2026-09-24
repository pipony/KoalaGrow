"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActiveTimer } from "@/lib/services/timers";
import StopTimerDialog, { fmtElapsed } from "./StopTimerDialog";

export default function TimerCard({ initialTimer }: { initialTimer: ActiveTimer }) {
  const router = useRouter();
  const [timer, setTimer] = useState(initialTimer);
  // 惰性初始化：避免 react-hooks/purity 报 Date.now() 渲染期不纯
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!timer) return; // 无计时时不跑秒表，避免每秒空渲染
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [timer]);

  if (!timer) return null;

  const elapsedMs = now - new Date(timer.startedAt).getTime();

  return (
    <section className="rounded-2xl bg-orange-600 p-5 text-white shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-white/90">⏱ 正在学习</div>
          <div className="mt-1 font-semibold">{timer.taskTitle}</div>
        </div>
        <div className="font-mono text-3xl font-bold tabular-nums">{fmtElapsed(elapsedMs)}</div>
      </div>
      <button
        onClick={() => setOpen(true)}
        className="mt-3 w-full rounded-[10px] bg-orange-700 py-2 text-sm hover:bg-orange-800"
      >
        停止并记录
      </button>

      {open && (
        <StopTimerDialog
          timer={timer}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            setTimer(null);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
