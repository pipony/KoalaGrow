import Link from "next/link";
import { getDb } from "@/db";
import { searchAll } from "@/lib/services/search";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const r = query ? searchAll(getDb(), query) : { tasks: [], subtasks: [], memos: [] };
  const total = r.tasks.length + r.subtasks.length + r.memos.length;

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">🔍 搜索“{query}” · {total} 条结果</h1>
      {!query && <p className="py-12 text-center text-gray-400">输入关键词开始搜索</p>}
      {query && total === 0 && <p className="py-12 text-center text-gray-400">没有找到相关内容</p>}
      {r.tasks.length > 0 && (
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-semibold">任务 · {r.tasks.length}</h2>
          <ul className="space-y-2">
            {r.tasks.map((h) => (
              <li key={h.id}>
                <Link href={`/tasks/${h.id}`} className="font-medium text-blue-700 hover:underline">{h.title}</Link>
                <p className="mt-0.5 text-xs text-gray-500">{h.snippet}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.subtasks.length > 0 && (
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-semibold">子任务 · {r.subtasks.length}</h2>
          <ul className="space-y-2">
            {r.subtasks.map((h) => (
              <li key={h.id}>
                <Link href={`/tasks/${h.taskId}`} className="text-sm font-medium text-blue-700 hover:underline">
                  {h.title}
                </Link>
                <span className="ml-2 text-xs text-gray-400">属于「{h.taskTitle}」</span>
                <p className="mt-0.5 text-xs text-gray-500">{h.snippet}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.memos.length > 0 && (
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-semibold">Memo · {r.memos.length}</h2>
          <ul className="space-y-2">
            {r.memos.map((h) => (
              <li key={h.id}>
                <Link href={`/tasks/${h.taskId}`} className="text-sm text-blue-700 hover:underline">
                  {h.eventDate} · {h.taskTitle}
                </Link>
                <p className="mt-0.5 text-xs text-gray-600">{h.snippet}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
