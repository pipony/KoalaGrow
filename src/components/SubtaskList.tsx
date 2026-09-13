"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { Subtask } from "@/db/schema";

export default function SubtaskList({ taskId, initial }: { taskId: number; initial: Subtask[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [title, setTitle] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    if (busy) return; // Enter 路径绕过按钮 disabled，防重复提交
    if (!title.trim()) return;
    setBusy(true);
    try {
      const s = (await api(`/api/tasks/${taskId}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: title.trim() }),
      })) as Subtask;
      setItems([...items, s]);
      setTitle("");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(s: Subtask) {
    const prev = items;
    setItems(items.map((i) => (i.id === s.id ? { ...i, done: s.done ? 0 : 1 } : i)));
    try {
      await api(`/api/subtasks/${s.id}`, { method: "PATCH", body: JSON.stringify({ done: !s.done }) });
      setError("");
      router.refresh();
    } catch (e) {
      setItems(prev); // 回滚
      setError((e as Error).message);
    }
  }

  async function saveNotes(s: Subtask, notes: string) {
    await api(`/api/subtasks/${s.id}`, { method: "PATCH", body: JSON.stringify({ notes }) });
    router.refresh();
  }

  async function remove(s: Subtask) {
    const prev = items;
    setItems(items.filter((i) => i.id !== s.id));
    try {
      await api(`/api/subtasks/${s.id}`, { method: "DELETE" });
      setError("");
      router.refresh();
    } catch (e) {
      setItems(prev);
      setError((e as Error).message);
    }
  }

  const [moving, setMoving] = useState(false);
  async function move(id: number, direction: "up" | "down") {
    setMoving(true);
    try {
      const res = await api(`/api/subtasks/${id}/move`, {
        method: "POST",
        body: JSON.stringify({ direction }),
      });
      setItems((res as { items: Subtask[] }).items);
      router.refresh();
    } finally {
      setMoving(false);
    }
  }

  const allDone = items.length > 0 && items.every((i) => i.done);

  return (
    <section className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">
        ✅ 子任务
        {allDone && <span className="ml-2 text-xs text-green-600">全部完成，可把进度设为 100%</span>}
      </h2>
      <ul className="space-y-1">
        {items.map((s, idx) => (
          <li key={s.id} className="rounded-lg px-2 py-1.5 hover:bg-orange-50">
            <div className="flex items-center gap-2">
              <input type="checkbox" checked={!!s.done} onChange={() => toggle(s)} className="accent-orange-500" />
              <span className={`flex-1 text-sm ${s.done ? "text-gray-500 line-through" : ""}`}>{s.title}</span>
              <button
                onClick={() => move(s.id, "up")}
                disabled={idx === 0 || moving}
                className="text-xs text-gray-300 hover:text-gray-600 disabled:opacity-30"
                title="上移"
              >↑</button>
              <button
                onClick={() => move(s.id, "down")}
                disabled={idx === items.length - 1 || moving}
                className="text-xs text-gray-300 hover:text-gray-600 disabled:opacity-30"
                title="下移"
              >↓</button>
              {s.notes && <span className="text-xs text-amber-600" title="有笔记">🖊</span>}
              <button onClick={() => setExpanded(expanded === s.id ? null : s.id)}
                className="text-xs text-gray-300 hover:text-gray-600">笔记</button>
              <button onClick={() => remove(s)}
                className="text-xs text-gray-300 hover:text-red-600">删除</button>
            </div>
            {expanded === s.id && <SubtaskNotes subtask={s} onSave={saveNotes} />}
          </li>
        ))}
      </ul>
      <div className="flex gap-2 pt-1">
        <input value={title} onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="新的子任务，回车添加" className="flex-1 rounded-[10px] border border-orange-200 px-3 py-1.5 text-sm focus:border-orange-600 focus:outline-none" />
        <button onClick={add} disabled={busy || !title.trim()}
          className="rounded-[10px] bg-orange-500 px-3 py-1.5 text-sm text-white hover:bg-orange-600 disabled:opacity-50">添加</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function SubtaskNotes({ subtask, onSave }: { subtask: Subtask; onSave: (s: Subtask, notes: string) => Promise<void> }) {
  const [notes, setNotes] = useState(subtask.notes);
  const [saved, setSaved] = useState(false);
  return (
    <div className="mt-2 space-y-1 pl-7">
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
        placeholder="这个子任务的笔记…"
        className="w-full rounded-[10px] border border-orange-200 p-2 font-mono text-xs focus:border-orange-600 focus:outline-none" />
      <button
        onClick={async () => { await onSave(subtask, notes); setSaved(true); setTimeout(() => setSaved(false), 1500); }}
        className="rounded-[10px] bg-orange-100 px-2 py-1 text-xs hover:bg-orange-200">
        {saved ? "已保存 ✓" : "保存笔记"}
      </button>
    </div>
  );
}
