"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { Resource } from "@/db/schema";

export default function ResourceList({ taskId, initial }: { taskId: number; initial: Resource[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState<Resource | null>(null);
  const [error, setError] = useState("");

  async function add() {
    if (!title.trim() || !url.trim()) return;
    setError("");
    try {
      const r = (await api(`/api/tasks/${taskId}/resources`, {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), url: url.trim() }),
      })) as Resource;
      setItems([...items, r]);
      setTitle(""); setUrl("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message); // add 失败未插入，不回滚列表，保留输入
    }
  }

  async function remove(r: Resource) {
    setError("");
    const prev = items;
    setItems(items.filter((i) => i.id !== r.id));
    try {
      await api(`/api/resources/${r.id}`, { method: "DELETE" });
      router.refresh();
    } catch (e) {
      setItems(prev); // 回滚
      setError((e as Error).message);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setError("");
    try {
      const r = (await api(`/api/resources/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: editing.title, url: editing.url, note: editing.note }),
      })) as Resource;
      setItems(items.map((i) => (i.id === r.id ? r : i)));
      setEditing(null);
      router.refresh();
    } catch (e) {
      // 失败保留 editing 态（草稿不丢），items 不动
      setError((e as Error).message);
    }
  }

  const [moving, setMoving] = useState(false);
  async function move(id: number, direction: "up" | "down") {
    setError("");
    setMoving(true);
    try {
      const res = await api(`/api/resources/${id}/move`, {
        method: "POST",
        body: JSON.stringify({ direction }),
      });
      setItems((res as { items: Resource[] }).items);
      router.refresh();
    } catch (e) {
      setError((e as Error).message); // 失败不改 items（无乐观更新，服务端为排序权威）
    } finally {
      setMoving(false);
    }
  }

  return (
    <section className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">🔗 资源链接</h2>
      <ul className="space-y-1">
        {items.map((r, idx) => (
          <li key={r.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-orange-50">
            {editing?.id === r.id ? (
              <div className="flex flex-1 flex-wrap gap-2">
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-40 rounded-[10px] border border-orange-200 px-2 py-1 text-sm" />
                <input value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                  className="flex-1 rounded-[10px] border border-orange-200 px-2 py-1 text-sm" />
                <input value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                  placeholder="备注" className="w-32 rounded-[10px] border border-orange-200 px-2 py-1 text-sm" />
                <button onClick={saveEdit} className="rounded-[10px] bg-orange-100 px-2 py-1 text-xs text-orange-700 hover:bg-orange-200">保存</button>
                <button onClick={() => setEditing(null)} className="text-xs text-gray-500">取消</button>
              </div>
            ) : (
              <>
                <a href={r.url} target="_blank" rel="noreferrer"
                  title={`${r.title}（${r.url}）`}
                  className="flex-1 truncate text-sm text-orange-700 hover:underline">
                  {/* 展示带原网址：名称（原url），长链接截断、悬停看全 */}
                  {r.title}（<span className="text-gray-500">{r.url}</span>）
                </a>
                <button
                  onClick={() => move(r.id, "up")}
                  disabled={idx === 0 || moving}
                  className="text-xs text-gray-300 hover:text-gray-600 disabled:opacity-30"
                  title="上移"
                >↑</button>
                <button
                  onClick={() => move(r.id, "down")}
                  disabled={idx === items.length - 1 || moving}
                  className="text-xs text-gray-300 hover:text-gray-600 disabled:opacity-30"
                  title="下移"
                >↓</button>
                {r.note && <span className="text-xs text-gray-500">{r.note}</span>}
                <button onClick={() => setEditing(r)} className="text-xs text-gray-300 hover:text-gray-600">编辑</button>
                <button onClick={() => remove(r)} className="text-xs text-gray-300 hover:text-red-600">删除</button>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="flex gap-2 pt-1">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="标题"
          className="w-36 rounded-[10px] border border-orange-200 px-3 py-1.5 text-sm focus:border-orange-600 focus:outline-none" />
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…"
          className="flex-1 rounded-[10px] border border-orange-200 px-3 py-1.5 text-sm focus:border-orange-600 focus:outline-none" />
        <button onClick={add} disabled={!title.trim() || !url.trim()}
          className="rounded-[10px] bg-orange-100 px-3 py-1.5 text-sm text-orange-700 hover:bg-orange-200 disabled:opacity-50">添加</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
