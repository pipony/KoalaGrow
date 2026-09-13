"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { ActiveTimer } from "@/lib/services/timers";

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
  const mine = activeTimer?.taskId === taskId;

  async function start() {
    setBusy(true);
    setError("");
    try {
      await api("/api/timer", { method: "POST", body: JSON.stringify({ taskId }) });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (mine) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-100 px-3 py-1.5 text-sm text-gray-600">
        ⏱ 本任务计时中，去首页停止并记录
      </div>
    );
  }
  if (activeTimer) {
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
