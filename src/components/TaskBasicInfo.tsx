"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { TASK_STATUSES } from "@/lib/validation";
import { STATUS_META } from "@/lib/status-style";
import type { Task } from "@/db/schema";
import StarButton from "./StarButton";

export default function TaskBasicInfo({ task, days }: { task: Task; days: number }) {
  const router = useRouter();
  const [title, setTitle] = useState(task.title);
  const [category, setCategory] = useState(task.category);
  const [tags, setTags] = useState((JSON.parse(task.tags) as string[]).join(", "));
  const [status, setStatus] = useState(task.status);
  const [progress, setProgress] = useState(task.progress);
  // 锁令牌随 prop 同步，草稿不因兄弟编辑器保存而丢失
  // （渲染期比较前值同步，语义等同原 useEffect 版，且无级联渲染）
  const [lock, setLock] = useState(task.updatedAt);
  const [prevUpdatedAt, setPrevUpdatedAt] = useState(task.updatedAt);
  if (prevUpdatedAt !== task.updatedAt) {
    setPrevUpdatedAt(task.updatedAt);
    setLock(task.updatedAt);
  }
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function save() {
    setState("saving");
    setError("");
    try {
      const updated = (await api(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title,
          category,
          tags: tags.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
          status,
          progress,
          updatedAt: lock,
        }),
      })) as { updatedAt: string };
      setLock(updated.updatedAt);
      setState("saved");
      router.refresh();
      setTimeout(() => setState("idle"), 1500);
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  }

  async function remove() {
    if (!confirm(`确定删除「${task.title}」？所有子任务、资源与学习事件会一并删除。`)) return;
    await api(`/api/tasks/${task.id}`, { method: "DELETE" });
    router.push("/tasks");
    router.refresh();
  }

  return (
    <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)}
          className="flex-1 rounded-[10px] border border-orange-200 px-3 py-2 text-lg font-semibold focus:border-orange-600 focus:outline-none" />
        <StarButton taskId={task.id} starred={task.starred === 1}
          className="rounded-[10px] border border-orange-200 px-3 hover:border-amber-300" />
        <button onClick={remove} title="删除任务"
          className="rounded-[10px] border border-orange-200 px-3 text-gray-500 hover:border-red-300 hover:text-red-600">🗑</button>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="分类"
          className="w-32 rounded-[10px] border border-orange-200 px-2 py-1 focus:border-orange-600 focus:outline-none" />
        <select value={status} onChange={(e) => setStatus(e.target.value)}
          className="rounded-[10px] border border-orange-200 px-2 py-1 focus:border-orange-600 focus:outline-none">
          {TASK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
        </select>
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="标签，逗号分隔"
          className="flex-1 rounded-[10px] border border-orange-200 px-2 py-1 focus:border-orange-600 focus:outline-none" />
      </div>
      <div className="flex items-center gap-3">
        <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))}
          className="flex-1 accent-orange-500" />
        <span className="w-12 text-right text-sm text-gray-600">{progress}%</span>
      </div>
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>累计学习 {days} 天</span>
        <span>创建于 {task.createdAt.slice(0, 10)}</span>
      </div>
      {error && <p className="text-sm text-red-600">{error} <button className="underline" onClick={() => router.refresh()}>刷新</button></p>}
      <button onClick={save} disabled={state === "saving"}
        className="rounded-[10px] bg-orange-100 px-4 py-1.5 text-sm text-orange-700 hover:bg-orange-200 disabled:opacity-50">
        {state === "saving" ? "保存中…" : state === "saved" ? "已保存 ✓" : "保存"}
      </button>
    </section>
  );
}
