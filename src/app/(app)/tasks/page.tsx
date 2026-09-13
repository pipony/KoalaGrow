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
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const db = getDb();
  const counts = poolCounts(db);
  const active = status && TASK_STATUSES.includes(status as never) ? status : undefined;
  const list = listTasks(db, active ? { status: active } : {});

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">📚 学习池</h1>
        <NewTaskButton />
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/tasks"
          className={`rounded-full px-3 py-1 text-sm ${!active ? "bg-gray-900 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
          全部
        </Link>
        {TASK_STATUSES.map((s) => (
          <Link key={s} href={`/tasks?status=${s}`}
            className={`rounded-full px-3 py-1 text-sm ${active === s ? "bg-gray-900 text-white" : "bg-white text-gray-600 shadow-sm"}`}>
            {STATUS_LABEL[s]} {counts[s]}
          </Link>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="py-16 text-center text-gray-400">这里还没有任务，点右上角新建一个吧</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => <TaskCard key={t.id} task={t} />)}
        </div>
      )}
    </main>
  );
}
