"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { api } from "@/lib/client";
import type { LearningEvent } from "@/db/schema";

export default function EventTimeline({ taskId, initial }: { taskId: number; initial: LearningEvent[] }) {
  const router = useRouter();
  const [events, setEvents] = useState(initial);
  // 本地时区日期，勿用 toISOString（UTC，凌晨会记到前一天）
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [minutes, setMinutes] = useState("");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const byDate = useMemo(() => {
    const m = new Map<string, LearningEvent[]>();
    for (const e of events) {
      const list = m.get(e.eventDate) ?? [];
      list.push(e);
      m.set(e.eventDate, list);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [events]);

  async function add() {
    if (busy) return; // Enter 路径绕过按钮 disabled，防重复提交
    if (!memo.trim() && !minutes) return; // 至少有时长或 memo
    setError("");
    setBusy(true);
    try {
      const e = (await api(`/api/tasks/${taskId}/events`, {
        method: "POST",
        body: JSON.stringify({
          eventDate: date,
          durationMin: minutes ? Number(minutes) : null,
          memo: memo.trim() || null,
        }),
      })) as LearningEvent;
      setEvents([e, ...events]);
      setMinutes(""); setMemo("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message); // add 失败未插入，不回滚列表，保留输入
    } finally {
      setBusy(false);
    }
  }

  async function remove(e: LearningEvent) {
    setError("");
    const prev = events;
    setEvents(events.filter((i) => i.id !== e.id));
    try {
      await api(`/api/events/${e.id}`, { method: "DELETE" });
      router.refresh();
    } catch (e2) {
      setEvents(prev); // 回滚
      setError((e2 as Error).message);
    }
  }

  return (
    <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">📅 学习记录</h2>
      <div className="flex flex-wrap gap-2">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="rounded-[10px] border border-orange-200 px-2 py-1.5 text-sm focus:border-orange-600 focus:outline-none" />
        <input type="number" min={0} placeholder="分钟" value={minutes} onChange={(e) => setMinutes(e.target.value)}
          className="w-20 rounded-[10px] border border-orange-200 px-2 py-1.5 text-sm focus:border-orange-600 focus:outline-none" />
        <input value={memo} onChange={(e) => setMemo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="学了什么？（memo）" className="flex-1 rounded-[10px] border border-orange-200 px-3 py-1.5 text-sm focus:border-orange-600 focus:outline-none" />
        <button onClick={add} disabled={busy}
          className="rounded-[10px] bg-orange-100 px-3 py-1.5 text-sm text-orange-700 hover:bg-orange-200 disabled:opacity-50">记一笔</button>
      </div>
      <div className="space-y-4">
        {byDate.map(([d, list]) => (
          <div key={d}>
            <div className="mb-1 text-xs font-medium text-gray-500">
              {d} · 学习 {list.reduce((s, e) => s + (e.durationMin ?? 0), 0)} 分钟
            </div>
            <ul className="space-y-1 border-l-2 border-orange-100 pl-4">
              {list.map((e) => (
                <li key={e.id} className="flex items-baseline gap-2 text-sm">
                  <span className="w-14 shrink-0 text-gray-500">{e.durationMin != null ? `${e.durationMin}min` : "打卡"}</span>
                  <span className="flex-1 text-gray-800">{e.memo ?? <span className="text-gray-300">（无 memo）</span>}</span>
                  <button onClick={() => remove(e)}
                    className="text-xs text-gray-300 hover:text-red-600">删除</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {byDate.length === 0 && <p className="py-4 text-center text-sm text-gray-400">还没有学习记录，记第一笔吧</p>}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
