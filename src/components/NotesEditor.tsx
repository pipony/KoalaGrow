"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Markdown from "react-markdown";
import { api, ApiError } from "@/lib/client";
import { splitNotes, joinNotes, paginateNotes, pageList, NOTES_PAGE_SIZE } from "@/lib/notes";
import { useDraftCache } from "@/lib/draft-cache";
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
  const draftCache = useDraftCache(taskId, field);
  const [lock, setLock] = useState(updatedAt);
  const [prevUpdatedAt, setPrevUpdatedAt] = useState(updatedAt);
  // 已在本地体现的服务端版本：自己保存或 409 同步都会推进；
  // prop 带来"陌生"版本 = 他端/他标签页保存过 → 重置为服务端段落，防止旧本地状态重试时覆盖
  const [appliedAt, setAppliedAt] = useState(updatedAt);
  const [segments, setSegments] = useState<string[]>(() => splitNotes(initialNotes));
  // 挂载时从 localStorage 恢复未保存草稿：text 回填底部输入框；
  // editing 仅当原文未被（他端）改动（segments[index] === base）才恢复，否则丢弃——宁可不恢复也不错位
  const [restored] = useState(() => {
    const d = draftCache.read();
    const segs = splitNotes(initialNotes);
    const e = d?.editing;
    const editing = e && segs[e.index] === e.base ? { index: e.index, draft: e.draft } : null;
    return { text: d?.text ?? "", editing, has: Boolean(d?.text.trim()) || editing !== null };
  });
  // null = 停在最后一页（最新格子贴近输入框）；paginateNotes 负责把页码钳回有效范围
  const [page, setPage] = useState<number | null>(null);
  const [text, setText] = useState(() => restored.text);
  const [editing, setEditing] = useState<{ index: number; draft: string } | null>(() => restored.editing);
  const [restoredFlag, setRestoredFlag] = useState(() => restored.has); // 「放弃」后永久关闭提示
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const paginated = paginateNotes(segments, page ?? Number.MAX_SAFE_INTEGER);
  const start = paginated.page * NOTES_PAGE_SIZE; // 当前页首格的全局索引（编辑/删除按全局段号操作）

  if (prevUpdatedAt !== updatedAt) {
    setPrevUpdatedAt(updatedAt);
    setLock(updatedAt);
    if (updatedAt !== appliedAt) {
      setSegments(splitNotes(initialNotes));
      setEditing(null); // 段落索引已失效
      draftCache.clearEditing(); // 缓存里的 editing 同步作废；text 草稿保留供重发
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
    draftCache.clearEditing(); // 段落已重置：编辑态缓存作废，text 草稿保留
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
    setPage(null); // 新段追加在末尾：跟随最后一页，发送后立即可见
    setText("");
    const outcome = await saveNotes(next, () => {
      setSegments(segments); // 闭包即发送前快照
      setText(text);
    });
    if (outcome === "conflict") setText(text); // 段落已重置为服务端内容，草稿还回来供重发
    if (outcome === "saved") draftCache.clearText(); // 失败/冲突不清缓存：草稿仍可恢复
  }
  async function remove(i: number) {
    if (busy) return;
    setEditing(null); // 删除段会使后续段索引前移，编辑态随之失效，避免 saveEdit 覆盖错段
    draftCache.clearEditing();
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
    const outcome = await saveNotes(next, () => {
      setSegments(segments);
      setEditing(prevEditing); // 恢复编辑草稿
    });
    if (outcome === "saved") draftCache.clearEditing(); // 失败不清：编辑草稿仍可恢复
  }

  /** 放弃恢复的草稿：清输入框 + 编辑态 + 整个缓存键 */
  function discardRestored() {
    setText("");
    setEditing(null);
    draftCache.discard();
    setRestoredFlag(false);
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
      {restoredFlag && (text.trim() !== "" || editing !== null) && (
        <div className="flex items-center justify-between rounded-[10px] bg-amber-50 px-3 py-1.5 text-xs text-amber-700">
          <span>已恢复未保存的草稿</span>
          <button onClick={discardRestored} className="underline hover:text-amber-900">放弃</button>
        </div>
      )}
      {segments.length === 0 ? (
        <p className="text-sm text-gray-400">{placeholder}</p>
      ) : (
        <>
          <ul className="space-y-2">
            {paginated.items.map((seg, li) => {
              const i = start + li; // 全局段索引
              return (
                <li key={`${i}-${seg.slice(0, 20)}`} className="rounded-[10px] border border-orange-100 px-3 py-2"
                  onDoubleClick={() => {
                    // 双击进编辑；正在编辑本格时忽略，避免 textarea 内双击选词把草稿重置回原文
                    if (!busy && editing?.index !== i) {
                      setEditing({ index: i, draft: seg });
                      draftCache.saveEditing({ index: i, draft: seg, base: seg }); // base = 进入编辑时的原文快照
                    }
                  }}>
                  {editing?.index === i ? (
                    <div className="space-y-2">
                      <textarea autoFocus value={editing.draft} rows={5}
                        onChange={(e) => {
                          setEditing({ ...editing, draft: e.target.value });
                          draftCache.saveEditing({ ...editing, draft: e.target.value, base: segments[i] });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setEditing(null);
                            draftCache.clearEditing(); // 主动取消：不恢复
                          }
                          else if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) saveEdit();
                        }}
                        className="w-full rounded-[10px] border border-orange-200 p-2 font-mono text-sm focus:border-orange-600 focus:outline-none" />
                      <div className="flex justify-end gap-2">
                        <button onClick={saveEdit} disabled={busy || !editing.draft.trim()}
                          className="rounded-[10px] bg-orange-100 px-3 py-0.5 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">保存</button>
                        <button onClick={() => { setEditing(null); draftCache.clearEditing(); }}
                          className="py-0.5 text-xs text-gray-500 hover:text-gray-700">取消</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="prose prose-sm max-w-none text-gray-800" title="双击可直接编辑"><Markdown>{seg}</Markdown></div>
                      <div className="mt-1 flex justify-end gap-2">
                        <CopyTextButton text={seg}
                          className="rounded-[10px] bg-orange-100 px-2.5 py-0.5 text-xs text-orange-700 hover:bg-orange-200" />
                        <button onClick={() => { setEditing({ index: i, draft: seg }); draftCache.saveEditing({ index: i, draft: seg, base: seg }); }} disabled={busy}
                          className="rounded-[10px] bg-orange-100 px-2.5 py-0.5 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">编辑</button>
                        <button onClick={() => remove(i)} disabled={busy}
                          className="py-0.5 text-xs text-gray-300 hover:text-red-600">删除</button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {paginated.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 text-xs text-gray-500">
              <span className="mr-1">共 {segments.length} 段</span>
              <button onClick={() => setPage(paginated.page - 1)} disabled={paginated.page === 0}
                className="rounded-[10px] bg-orange-100 px-2.5 py-0.5 text-orange-700 hover:bg-orange-200 disabled:opacity-40">上一页</button>
              {pageList(paginated.totalPages, paginated.page).map((p, idx) =>
                p === "…" ? (
                  <span key={`gap-${idx}`} className="px-0.5 select-none">…</span>
                ) : (
                  <button key={p} onClick={() => setPage(p)} aria-current={paginated.page === p ? "page" : undefined}
                    className={`min-w-[1.6rem] rounded-[10px] px-1.5 py-0.5 ${
                      paginated.page === p
                        ? "bg-orange-500 text-white"
                        : "bg-orange-100 text-orange-700 hover:bg-orange-200"
                    }`}>{p + 1}</button>
                ),
              )}
              <button onClick={() => setPage(paginated.page + 1)} disabled={paginated.page === paginated.totalPages - 1}
                className="rounded-[10px] bg-orange-100 px-2.5 py-0.5 text-orange-700 hover:bg-orange-200 disabled:opacity-40">下一页</button>
            </div>
          )}
        </>
      )}
      <div className="space-y-1 pt-1">
        <textarea value={text} onChange={(e) => { setText(e.target.value); draftCache.saveText(e.target.value); }} rows={3}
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
