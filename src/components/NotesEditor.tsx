"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Markdown from "react-markdown";
import { api } from "@/lib/client";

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
  const [text, setText] = useState(initialNotes);
  // 锁令牌随 prop 同步，草稿不因兄弟编辑器保存而丢失
  // （渲染期比较前值同步，语义等同原 useEffect 版，且无级联渲染）
  const [lock, setLock] = useState(updatedAt);
  const [prevUpdatedAt, setPrevUpdatedAt] = useState(updatedAt);
  if (prevUpdatedAt !== updatedAt) {
    setPrevUpdatedAt(updatedAt);
    setLock(updatedAt);
  }
  // 默认 Markdown 预览态：阅读优先，点"编辑"进入 textarea
  const [preview, setPreview] = useState(true);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function save() {
    setState("saving");
    setError("");
    try {
      const updated = (await api(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ [field]: text, updatedAt: lock }),
      })) as { updatedAt: string };
      setLock(updated.updatedAt);
      setPreview(true); // 保存成功回到浏览态
      setState("saved");
      router.refresh();
      setTimeout(() => setState("idle"), 1500);
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  }

  return (
    <section className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <button onClick={() => setPreview(!preview)} className="text-xs text-gray-500 hover:text-gray-800">
          {preview ? "编辑" : "预览"}
        </button>
      </div>
      {preview ? (
        <div className="min-h-32 prose prose-sm max-w-none text-gray-800">
          {text ? <Markdown>{text}</Markdown> : <p className="text-gray-400">{placeholder}</p>}
        </div>
      ) : (
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} rows={10}
          className="w-full rounded-[10px] border border-orange-200 p-3 font-mono text-sm focus:border-orange-600 focus:outline-none" />
      )}
      {error && <p className="text-sm text-red-600">{error} <button className="underline" onClick={() => router.refresh()}>刷新</button></p>}
      <button onClick={save} disabled={state === "saving"}
        className="rounded-[10px] bg-orange-100 px-4 py-1.5 text-sm text-orange-700 hover:bg-orange-200 disabled:opacity-50">
        {state === "saving" ? "保存中…" : state === "saved" ? "已保存 ✓" : "保存"}
      </button>
    </section>
  );
}
