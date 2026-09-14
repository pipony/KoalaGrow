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
    setError("");
    setBusy(true);
    try {
      const s = (await api(`/api/tasks/${taskId}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: title.trim() }),
      })) as Subtask;
      setItems([...items, s]);
      setTitle("");
    } catch (e) {
      setError((e as Error).message); // add 失败未插入，不回滚列表，保留输入
    } finally {
      setBusy(false);
    }
  }

  async function toggle(s: Subtask) {
    setError("");
    const prev = items;
    setItems(items.map((i) => (i.id === s.id ? { ...i, done: s.done ? 0 : 1 } : i)));
    try {
      await api(`/api/subtasks/${s.id}`, { method: "PATCH", body: JSON.stringify({ done: !s.done }) });
      router.refresh();
    } catch (e) {
      setItems(prev); // 回滚
      setError((e as Error).message);
    }
  }

  async function saveNotes(s: Subtask, notes: string) {
    setError("");
    try {
      await api(`/api/subtasks/${s.id}`, { method: "PATCH", body: JSON.stringify({ notes }) });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(s: Subtask) {
    setError("");
    const prev = items;
    setItems(items.filter((i) => i.id !== s.id));
    try {
      await api(`/api/subtasks/${s.id}`, { method: "DELETE" });
      router.refresh();
    } catch (e) {
      setItems(prev);
      setError((e as Error).message);
    }
  }

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");
  async function importBulk() {
    if (bulkBusy) return;
    if (!bulkText.trim()) return;
    setBulkBusy(true);
    setBulkError("");
    try {
      const res = await api(`/api/tasks/${taskId}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ titles: bulkText.split("\n") }),
      });
      setItems([...items, ...(res as { items: Subtask[] }).items]);
      setBulkText("");
      setBulkOpen(false);
      router.refresh();
    } catch (e) {
      setBulkError((e as Error).message);
    } finally {
      setBulkBusy(false);
    }
  }

  const [moving, setMoving] = useState(false);
  async function move(id: number, direction: "up" | "down") {
    setError("");
    setMoving(true);
    try {
      const res = await api(`/api/subtasks/${id}/move`, {
        method: "POST",
        body: JSON.stringify({ direction }),
      });
      setItems((res as { items: Subtask[] }).items);
      router.refresh();
    } catch (e) {
      setError((e as Error).message); // 失败不改 items（服务端为排序权威）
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
          className="rounded-[10px] bg-orange-100 px-3 py-1.5 text-sm text-orange-700 hover:bg-orange-200 disabled:opacity-50">添加</button>
        <button onClick={() => setBulkOpen(!bulkOpen)}
          className="rounded-[10px] bg-orange-100 px-3 py-1.5 text-sm text-orange-700 hover:bg-orange-200">批量</button>
      </div>
      {bulkOpen && (
        <div className="space-y-2 rounded-[10px] border border-orange-200 bg-orange-50 p-3">
          <textarea value={bulkText} onChange={(e) => setBulkText(e.target.value)} rows={4}
            placeholder={"每行一个子任务，如：\nBuffer Pool\nLRU 列表\n脏页刷新"}
            className="w-full rounded-[10px] border border-orange-200 bg-white p-2 text-sm focus:border-orange-600 focus:outline-none" />
          {bulkError && <p className="text-xs text-red-600">{bulkError}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => setBulkOpen(false)} className="rounded-[10px] px-3 py-1 text-xs text-gray-500 hover:bg-orange-100">取消</button>
            <button onClick={importBulk} disabled={bulkBusy || !bulkText.trim()}
              className="rounded-[10px] bg-orange-100 px-3 py-1 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">
              {bulkBusy ? "导入中…" : "导入"}
            </button>
          </div>
        </div>
      )}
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
