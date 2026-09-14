"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { ActiveTimer } from "@/lib/services/timers";

function fmtElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}

export default function TimerCard({ initialTimer }: { initialTimer: ActiveTimer }) {
  const router = useRouter();
  const [timer, setTimer] = useState(initialTimer);
  // 惰性初始化：避免 react-hooks/purity 报 Date.now() 渲染期不纯
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [memo, setMemo] = useState("");
  const [duration, setDuration] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!timer) return; // 无计时时不跑秒表，避免每秒空渲染
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [timer]);

  if (!timer) return null;

  const elapsedMs = now - new Date(timer.startedAt).getTime();
  const elapsedMin = Math.max(1, Math.round(elapsedMs / 60_000));
  const over8h = elapsedMin > 480;

  function openDialog() {
    setMemo("");
    setDuration(over8h ? "" : String(elapsedMin));
    setError("");
    setOpen(true);
  }

  async function stop() {
    setBusy(true);
    setError("");
    try {
      await api("/api/timer/stop", {
        method: "POST",
        body: JSON.stringify({
          memo: memo.trim() || null,
          durationMin: duration ? Number(duration) : null,
        }),
      });
      setOpen(false);
      setTimer(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!confirm("放弃本次计时？（不生成学习记录）")) return;
    setBusy(true);
    try {
      await api("/api/timer/cancel", { method: "POST" });
      setOpen(false);
      setTimer(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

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
        onClick={openDialog}
        className="mt-3 w-full rounded-[10px] bg-orange-700 py-2 text-sm hover:bg-orange-800"
      >
        停止并记录
      </button>

      {open && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/50 px-4" onClick={() => { if (!busy) setOpen(false); }}>
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-gray-800 shadow-lg" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">停止计时</h2>
            <p className="text-sm text-gray-500">
              已计时 {fmtElapsed(elapsedMs)}{over8h && <span className="text-red-600">（超过 8 小时，请填写实际学习时长）</span>}
            </p>
            <input
              type="number" min={0} max={1440} value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="学习时长（分钟）"
              className="w-full rounded-[10px] border border-orange-200 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
            />
            <textarea
              value={memo} onChange={(e) => setMemo(e.target.value)} rows={3}
              placeholder="这次学了什么？（memo，可选）"
              className="w-full rounded-[10px] border border-orange-200 p-2 text-sm focus:border-orange-600 focus:outline-none"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button onClick={cancel} disabled={busy} className="rounded-[10px] px-3 py-2 text-sm text-gray-500 hover:bg-orange-100">
                放弃不计
              </button>
              <div className="flex gap-2">
                <button onClick={() => setOpen(false)} disabled={busy} className="rounded-[10px] px-4 py-2 text-sm text-gray-600 hover:bg-orange-100 disabled:opacity-50">继续计时</button>
                <button
                  onClick={stop}
                  disabled={busy || (over8h && !duration)}
                  className="rounded-[10px] bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50"
                >
                  {busy ? "保存中…" : "停止并记录"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
