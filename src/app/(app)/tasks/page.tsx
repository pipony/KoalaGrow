import Link from "next/link";
import { getDb } from "@/db";
import { listTasks } from "@/lib/services/tasks";
import { poolCounts } from "@/lib/services/stats";
import { TASK_STATUSES } from "@/lib/validation";
import NewTaskButton from "@/components/NewTaskButton";
import TaskCard from "@/components/TaskCard";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  inbox: "Inbox", planned: "Planned", in_progress: "In Progress",
  completed: "Completed", paused: "Paused",
};

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; tag?: string }>;
}) {
  const sp = await searchParams;
  const db = getDb();
  const counts = poolCounts(db);
  const active = sp.status && TASK_STATUSES.includes(sp.status as never) ? sp.status : undefined;
  const category = sp.category?.trim() || undefined;
  const tag = sp.tag?.trim() || undefined;
  const all = listTasks(db); // 聚合 chips 用全量
  const list = listTasks(db, { status: active, category, tag });

  const categories = [...new Set(all.map((t) => t.category).filter(Boolean))].sort();
  const tags = [...new Set(all.flatMap((t) => JSON.parse(t.tags) as string[]))].sort();

  const qs = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status: active, category, tag, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/tasks?${s}` : "/tasks";
  };

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">📚 学习池</h1>
        <NewTaskButton />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={qs({ status: undefined })}
          className={`rounded-full px-3 py-1 text-sm ${!active ? "bg-orange-500 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
          全部
        </Link>
        {TASK_STATUSES.map((s) => (
          <Link key={s} href={qs({ status: s })}
            className={`rounded-full px-3 py-1 text-sm ${active === s ? "bg-orange-500 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
            {STATUS_LABEL[s]} {counts[s]}
          </Link>
        ))}
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xs text-gray-400">分类</span>
          {categories.map((c) => (
            <Link key={c} href={qs({ category: category === c ? undefined : c })}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${category === c ? "border-orange-500 bg-orange-500 text-white" : "border-orange-200 bg-white text-gray-600"}`}>
              {c}
            </Link>
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xs text-gray-400">标签</span>
          {tags.map((t) => (
            <Link key={t} href={qs({ tag: tag === t ? undefined : t })}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${tag === t ? "border-orange-500 bg-orange-500 text-white" : "border-orange-200 bg-white text-gray-600"}`}>
              #{t}
            </Link>
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <p className="py-16 text-center text-gray-400">没有符合当前筛选的任务</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => <TaskCard key={t.id} task={t} />)}
        </div>
      )}
    </main>
  );
}
