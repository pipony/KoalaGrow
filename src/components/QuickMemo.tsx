"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { api } from "@/lib/client";

export default function QuickMemo({ tasks }: { tasks: { id: number; title: string }[] }) {
  const router = useRouter();
  const [taskId, setTaskId] = useState(tasks[0]?.id ?? 0);
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!taskId || !text.trim()) return;
    setBusy(true);
    try {
      await api(`/api/tasks/${taskId}/events`, {
        method: "POST",
        body: JSON.stringify({
          // 本地时区日期，勿用 toISOString（UTC，凌晨会记到前一天）
          eventDate: format(new Date(), "yyyy-MM-dd"),
          memo: text.trim(),
          durationMin: minutes ? Number(minutes) : null,
        }),
      });
      setText(""); setMinutes(""); setMsg({ text: "已记录 ✓", ok: true });
      router.refresh();
    } catch (e2) {
      setMsg({ text: (e2 as Error).message, ok: false });
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 2000);
    }
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="mb-3 font-semibold">⚡ 快速 memo</h2>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <select value={taskId} onChange={(e) => setTaskId(Number(e.target.value))}
          className="w-44 rounded-[10px] border border-orange-200 px-2 py-2 text-sm focus:border-orange-400 focus:outline-none">
          {tasks.length === 0 && <option value={0}>先去学习池建任务</option>}
          {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="今天学了…"
          className="flex-1 rounded-[10px] border border-orange-200 px-3 py-2 text-sm focus:border-orange-400 focus:outline-none" />
        <input type="number" min={0} placeholder="分钟" value={minutes} onChange={(e) => setMinutes(e.target.value)}
          className="w-20 rounded-[10px] border border-orange-200 px-2 py-2 text-sm focus:border-orange-400 focus:outline-none" />
        <button type="submit" disabled={busy || !taskId || !text.trim()}
          className="rounded-[10px] bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50">
          {busy ? "…" : "记录"}
        </button>
      </form>
      {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</p>}
    </section>
  );
}
