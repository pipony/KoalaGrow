import Link from "next/link";
import type { TaskWithStats } from "@/lib/services/tasks";

const STATUS_LABEL: Record<string, string> = {
  inbox: "Inbox", planned: "Planned", in_progress: "In Progress",
  completed: "Completed", paused: "Paused",
};

export default function TaskCard({ task }: { task: TaskWithStats }) {
  const tags: string[] = JSON.parse(task.tags);
  return (
    <Link href={`/tasks/${task.id}`} className="block rounded-2xl bg-white p-4 shadow-sm hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{task.title}</h3>
        <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-xs text-gray-600">
          {STATUS_LABEL[task.status]}
        </span>
      </div>
      {task.category && <p className="mt-1 text-xs text-gray-500">{task.category}</p>}
      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {tags.map((t) => (
            <span key={t} className="rounded bg-orange-100 px-1.5 py-0.5 text-xs text-orange-700">{t}</span>
          ))}
        </div>
      )}
      <div className="mt-3 h-1.5 rounded-full bg-orange-100">
        <div className="h-1.5 rounded-full bg-orange-500" style={{ width: `${task.progress}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-gray-500">
        <span>累计 {task.days} 天 · {task.totalMinutes} 分钟</span>
        <span>{task.lastEventDate ? `最近 ${task.lastEventDate}` : "未开始"}</span>
      </div>
    </Link>
  );
}
