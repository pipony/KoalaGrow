"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Markdown from "react-markdown";
import { api, ApiError } from "@/lib/client";
import { splitNotes, joinNotes } from "@/lib/notes";
import CopyTextButton from "./CopyTextButton";

/** 学习笔记按"段"编辑：发送一段即追加一个格子，格子可再编辑/删除（交互模式同 QuestionList） */
export default function NotesEditor({
  taskId, field, initialNotes, updatedAt, title, placeholder,
}: {
  taskId: number;
  field: "notes" | "questions";
  initialNotes: string;
  updatedAt: string;
  title: string;
  placeholder: string;
}) {
  const router = useRouter();
  const [lock, setLock] = useState(updatedAt);
  const [prevUpdatedAt, setPrevUpdatedAt] = useState(updatedAt);
  // 已在本地体现的服务端版本：自己保存或 409 同步都会推进；
  // prop 带来"陌生"版本 = 他端/他标签页保存过 → 重置为服务端段落，防止旧本地状态重试时覆盖
  const [appliedAt, setAppliedAt] = useState(updatedAt);
  const [segments, setSegments] = useState<string[]>(() => splitNotes(initialNotes));
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ index: number; draft: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (prevUpdatedAt !== updatedAt) {
    setPrevUpdatedAt(updatedAt);
    setLock(updatedAt);
    if (updatedAt !== appliedAt) {
      setSegments(splitNotes(initialNotes));
      setEditing(null); // 段落索引已失效
      setAppliedAt(updatedAt);
    }
  }

  /** 拉取服务端最新内容整体重置本地状态（409 冲突恢复） */
  async function resyncFromServer() {
    const fresh = (await api(`/api/tasks/${taskId}`)) as {
      task: { notes: string; questions: string; updatedAt: string };
    };
    const raw = field === "notes" ? fresh.task.notes : fresh.task.questions;
    setSegments(splitNotes(raw));
    setEditing(null);
    setLock(fresh.task.updatedAt);
    setAppliedAt(fresh.task.updatedAt);
    router.refresh(); // 让页面其余部分（updatedAt prop 等）对齐
  }

  /**
   * 保存段落列表：
   * - 成功：推进 lock/appliedAt 并 refresh
   * - 409：服务端有更新 → 拉最新重置本地（不能回滚旧快照，否则重试会覆盖他端内容）
   * - 其他错误（网络等）：调用 revert 回滚乐观状态
   */
  async function saveNotes(next: string[], revert: () => void): Promise<"saved" | "conflict" | "failed"> {
    setBusy(true);
    setError("");
    try {
      const res = (await api(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ [field]: joinNotes(next), updatedAt: lock }),
      })) as { updatedAt: string };
      setLock(res.updatedAt);
      setAppliedAt(res.updatedAt);
      router.refresh();
      return "saved";
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        try {
          await resyncFromServer();
          setError("内容已在别处更新，已同步为最新版本，请重试");
          return "conflict";
        } catch {
          // 同步本身失败（网络断）：落到普通报错 + 回滚
        }
      }
      setError((e as Error).message);
      revert();
      return "failed";
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const t = text.trim();
    if (!t || busy) return;
    const next = [...segments, t];
    setSegments(next);
    setText("");
    const outcome = await saveNotes(next, () => {
      setSegments(segments); // 闭包即发送前快照
      setText(text);
    });
    if (outcome === "conflict") setText(text); // 段落已重置为服务端内容，草稿还回来供重发
  }
  async function remove(i: number) {
    if (busy) return;
    setEditing(null); // 删除段会使后续段索引前移，编辑态随之失效，避免 saveEdit 覆盖错段
    const next = segments.filter((_, idx) => idx !== i);
    setSegments(next);
    await saveNotes(next, () => setSegments(segments));
  }
  async function saveEdit() {
    if (!editing || busy) return;
    const t = editing.draft.trim();
    if (!t) return;
    const prevEditing = editing;
    const next = segments.map((s, idx) => (idx === editing.index ? t : s));
    setSegments(next);
    setEditing(null);
    await saveNotes(next, () => {
      setSegments(segments);
      setEditing(prevEditing); // 恢复编辑草稿
    });
  }

  return (
    <section className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        {/* 复制全部：纯内容按空行连接，不含内部分段标记 */}
        <CopyTextButton text={segments.join("\n\n")} label="复制全部" disabled={segments.length === 0}
          className="rounded-[10px] bg-orange-500 px-4 py-1.5 text-sm text-white hover:bg-orange-600 disabled:opacity-50"
          failedClassName="rounded-[10px] bg-red-600 px-4 py-1.5 text-sm text-white disabled:opacity-50" />
      </div>
      {segments.length === 0 ? (
        <p className="text-sm text-gray-400">{placeholder}</p>
      ) : (
        <ul className="space-y-2">
          {segments.map((seg, i) => (
            <li key={`${i}-${seg.slice(0, 20)}`} className="rounded-[10px] border border-orange-100 px-3 py-2">
              {editing?.index === i ? (
                <div className="space-y-2">
                  <textarea autoFocus value={editing.draft} rows={5}
                    onChange={(e) => setEditing({ ...editing, draft: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setEditing(null);
                      else if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) saveEdit();
                    }}
                    className="w-full rounded-[10px] border border-orange-200 p-2 font-mono text-sm focus:border-orange-600 focus:outline-none" />
                  <div className="flex justify-end gap-2">
                    <button onClick={saveEdit} disabled={busy || !editing.draft.trim()}
                      className="rounded-[10px] bg-orange-100 px-3 py-0.5 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">保存</button>
                    <button onClick={() => setEditing(null)} className="py-0.5 text-xs text-gray-500 hover:text-gray-700">取消</button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="prose prose-sm max-w-none text-gray-800"><Markdown>{seg}</Markdown></div>
                  <div className="mt-1 flex justify-end gap-2">
                    <CopyTextButton text={seg}
                      className="rounded-[10px] bg-orange-100 px-2.5 py-0.5 text-xs text-orange-700 hover:bg-orange-200" />
                    <button onClick={() => setEditing({ index: i, draft: seg })} disabled={busy}
                      className="rounded-[10px] bg-orange-100 px-2.5 py-0.5 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">编辑</button>
                    <button onClick={() => remove(i)} disabled={busy}
                      className="py-0.5 text-xs text-gray-300 hover:text-red-600">删除</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1 pt-1">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3}
          onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing && send()}
          placeholder="新的一段…（段内支持 Markdown 多行，⌘/Ctrl+Enter 发送）"
          className="w-full rounded-[10px] border border-orange-200 p-3 font-mono text-sm focus:border-orange-600 focus:outline-none" />
        <div className="flex justify-end">
          <button onClick={send} disabled={busy || !text.trim()}
            className="rounded-[10px] bg-orange-500 px-4 py-1.5 text-sm text-white hover:bg-orange-600 disabled:opacity-50">
            {busy ? "…" : "发送"}
          </button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
