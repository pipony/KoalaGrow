"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { ActiveTimer } from "@/lib/services/timers";
import StopTimerDialog, { fmtElapsed } from "./StopTimerDialog";

export default function StartTimerButton({
  taskId,
  activeTimer,
}: {
  taskId: number;
  activeTimer: ActiveTimer;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [stopped, setStopped] = useState(false); // 本地立即收尾，不等 refresh 回传 timer=null
  const [now, setNow] = useState(() => Date.now());
  const mine = activeTimer?.taskId === taskId;

  useEffect(() => {
    if (!mine || stopped) return; // 仅本任务计时中才跑秒表
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mine, stopped]);

  async function start() {
    setBusy(true);
    setError("");
    try {
      await api("/api/timer", { method: "POST", body: JSON.stringify({ taskId }) });
      setStopped(false);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (mine && activeTimer && !stopped) {
    const elapsedMs = now - new Date(activeTimer.startedAt).getTime();
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-orange-200 bg-orange-100 px-3 py-1.5 text-sm text-gray-600">
        <span>
          ⏱ 本任务计时中{" "}
          <span className="font-mono font-semibold tabular-nums text-orange-700">{fmtElapsed(elapsedMs)}</span>
        </span>
        <button
          onClick={() => setOpen(true)}
          className="rounded-[10px] bg-orange-500 px-3 py-1 text-xs text-white hover:bg-orange-600"
        >
          停止并记录
        </button>
        {open && (
          <StopTimerDialog
            timer={activeTimer}
            onClose={() => setOpen(false)}
            onDone={() => {
              setOpen(false);
              setStopped(true);
              router.refresh();
            }}
          />
        )}
      </div>
    );
  }
  if (activeTimer && !stopped) {
    return (
      <div className="rounded-lg border border-orange-200 bg-orange-100 px-3 py-1.5 text-sm text-gray-500">
        ⏱ 「{activeTimer.taskTitle}」计时中，先停止它
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={start}
        disabled={busy}
        className="rounded-[10px] bg-orange-100 px-4 py-1.5 text-sm text-orange-700 hover:bg-orange-200 disabled:opacity-50"
      >
        {busy ? "开始中…" : "▶ 开始学习（正计时）"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
