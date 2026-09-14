"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { TASK_STATUSES } from "@/lib/validation";

const STATUS_LABEL: Record<string, string> = {
  inbox: "Inbox",
  planned: "Planned",
  in_progress: "In Progress",
  completed: "Completed",
  paused: "Paused",
};

export default function NewTaskButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState<string>("inbox");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Esc 关闭弹层（打开时才挂监听，卸载时清理）；保存中不响应，防误关
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, saving]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      const task = (await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title,
          category: category || undefined,
          tags: tags ? tags.split(/[,，]/).map((s) => s.trim()).filter(Boolean) : undefined,
          status,
        }),
      })) as { id: number };
      setOpen(false);
      setTitle(""); setCategory(""); setTags(""); setStatus("inbox");
      router.push(`/tasks/${task.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        onClick={() => { setError(""); setOpen(true); }}
        className="rounded-[10px] bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600"
      >
        + 新建任务
      </button>
      {open && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/30 px-4" onClick={() => { if (!saving) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="新建学习任务"
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">新建学习任务</h2>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="标题，如 MySQL InnoDB" autoFocus
              className="w-full rounded-[10px] border border-orange-200 px-3 py-2 focus:border-orange-600 focus:outline-none" />
            <div className="flex gap-3">
              <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="分类（可选）"
                className="w-1/2 rounded-[10px] border border-orange-200 px-3 py-2 focus:border-orange-600 focus:outline-none" />
              <select value={status} onChange={(e) => setStatus(e.target.value)}
                className="w-1/2 rounded-[10px] border border-orange-200 px-3 py-2 focus:border-orange-600 focus:outline-none">
                {TASK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="标签，逗号分隔（可选）"
              className="w-full rounded-[10px] border border-orange-200 px-3 py-2 focus:border-orange-600 focus:outline-none" />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setOpen(false)} disabled={saving} className="rounded-[10px] px-4 py-2 text-sm text-gray-600 hover:bg-orange-100 disabled:opacity-50">取消</button>
              <button onClick={save} disabled={saving || !title.trim()}
                className="rounded-[10px] bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50">
                {saving ? "创建中…" : "创建"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
