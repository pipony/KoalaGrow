"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export default function QuestionList({
  taskId, initialQuestions, updatedAt,
}: { taskId: number; initialQuestions: string; updatedAt: string }) {
  const router = useRouter();
  // lock 同步沿用渲染期模式（与 NotesEditor 一致，防兄弟编辑器保存丢草稿/409）
  const [lock, setLock] = useState(updatedAt);
  const [prevProp, setPrevProp] = useState(updatedAt);
  if (updatedAt !== prevProp) {
    setPrevProp(updatedAt);
    setLock(updatedAt);
  }
  const [items, setItems] = useState(initialQuestions.split("\n").map((s) => s.trim()).filter(Boolean));
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ index: number; draft: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function saveQuestions(next: string[]) {
    setBusy(true); setError("");
    try {
      const res = (await api(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ questions: next.join("\n"), updatedAt: lock }),
      })) as { updatedAt: string };
      setLock(res.updatedAt);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      throw e; // 交由调用方回滚乐观状态（items/输入/编辑草稿）
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const t = text.trim();
    if (!t || busy) return;
    const prev = items, prevText = text;
    const next = [...items, t];
    setItems(next); setText("");
    try {
      await saveQuestions(next);
    } catch {
      setItems(prev); setText(prevText); // 回滚快照，保留输入
    }
  }
  async function remove(i: number) {
    if (busy) return;
    setEditing(null); // 删除行会使后续行索引前移，编辑态随之失效，避免 saveEdit 覆盖错行
    const prev = items;
    const next = items.filter((_, idx) => idx !== i);
    setItems(next);
    try {
      await saveQuestions(next);
    } catch {
      setItems(prev); // 回滚快照
    }
  }
  async function saveEdit() {
    if (!editing || busy) return;
    const t = editing.draft.trim();
    if (!t) return;
    const prev = items, prevEditing = editing;
    const next = items.map((q, idx) => (idx === editing.index ? t : q));
    setItems(next);
    setEditing(null);
    try {
      await saveQuestions(next);
    } catch {
      setItems(prev); setEditing(prevEditing); // 回滚快照，恢复编辑草稿
    }
  }

  return (
    <section className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">❓ 卡壳与待推进（？）</h2>
      {items.length === 0 ? (
        <p className="text-sm text-gray-400">还没有记录问题，在下面输入框添加</p>
      ) : (
        <ul className="space-y-1">
          {items.map((q, i) => (
            <li key={`${i}-${q}`} className="group flex items-start gap-2 rounded-[10px] px-2 py-1.5 text-sm hover:bg-orange-50">
              {editing?.index === i ? (
                <>
                  <span className="text-amber-600">?</span>
                  <input value={editing.draft} autoFocus
                    onChange={(e) => setEditing({ ...editing, draft: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) saveEdit();
                      else if (e.key === "Escape") setEditing(null);
                    }}
                    className="flex-1 rounded-[10px] border border-orange-200 bg-white px-2 py-1 text-sm focus:border-orange-600 focus:outline-none" />
                  <button onClick={saveEdit} disabled={busy || !editing.draft.trim()}
                    className="rounded-[10px] bg-orange-100 px-2 py-0.5 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">保存</button>
                  <button onClick={() => setEditing(null)} className="py-0.5 text-xs text-gray-500 hover:text-gray-700">取消</button>
                </>
              ) : (
                <>
                  <span className="text-amber-600">?</span>
                  <span className="flex-1 text-gray-800">{q}</span>
                  <button onClick={() => setEditing({ index: i, draft: q })} disabled={busy}
                    className="rounded-[10px] bg-orange-100 px-2 py-0.5 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">编辑</button>
                  <button onClick={() => remove(i)} disabled={busy}
                    className="py-0.5 text-xs text-gray-300 hover:text-red-600">删除</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2 pt-1">
        <input value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
          placeholder="新的问题，回车添加"
          className="flex-1 rounded-[10px] border border-orange-200 bg-white px-3 py-1.5 text-sm focus:border-orange-600 focus:outline-none" />
        <button onClick={add} disabled={busy || !text.trim()}
          className="rounded-[10px] bg-orange-100 px-3 py-1.5 text-sm text-orange-700 hover:bg-orange-200 disabled:opacity-50">
          {busy ? "…" : "添加"}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error} <button className="underline" onClick={() => router.refresh()}>刷新</button></p>}
    </section>
  );
}
