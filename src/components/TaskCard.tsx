import Link from "next/link";
import type { TaskWithStats } from "@/lib/services/tasks";
import { STATUS_META } from "@/lib/status-style";
import StarButton from "./StarButton";

export default function TaskCard({ task }: { task: TaskWithStats }) {
  const tags: string[] = JSON.parse(task.tags);
  const starred = task.starred === 1;
  return (
    // 星标钮与 Link 平级叠放（button 不能嵌在 a 里）；h-full 让同行卡片等高
    <div className="relative h-full">
      <Link href={`/tasks/${task.id}`}
        className={`flex h-full flex-col rounded-2xl p-4 shadow-sm hover:shadow-md ${starred ? "bg-amber-50 ring-1 ring-amber-200" : "bg-white"}`}>
        {/* 标题区固定两行高：短标题也占满，进度条不再因标签/长标题下移错位 */}
        <h3 className="min-h-[3rem] pr-8 font-semibold leading-6 line-clamp-2">{task.title}</h3>
        {/* 元信息区固定单行高：状态胶囊 + 分类 + 标签，超出裁剪 */}
        <div className="mt-1 flex h-7 items-start gap-2 overflow-hidden text-xs">
          <span className={`shrink-0 rounded-full px-2 py-0.5 ${STATUS_META[task.status]?.soft ?? "bg-orange-50 text-gray-600"}`}>
            {STATUS_META[task.status]?.label ?? task.status}
          </span>
          {task.category && (
            <span className="max-w-[40%] shrink-0 truncate text-gray-500" title={task.category}>{task.category}</span>
          )}
          {tags.length > 0 && (
            <div className="flex h-5 min-w-0 flex-wrap gap-1 overflow-hidden">
              {tags.map((t) => (
                <span key={t} className="rounded bg-orange-100 px-1.5 py-0.5 text-orange-700">{t}</span>
              ))}
            </div>
          )}
        </div>
        {/* 底部区贴底对齐：同排卡片的进度条与统计行齐平 */}
        <div className="mt-auto pt-3">
          <div className="h-1.5 rounded-full bg-orange-100">
            <div className="h-1.5 rounded-full bg-orange-500" style={{ width: `${task.progress}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-gray-500">
            <span>累计 {task.days} 天 · {task.totalMinutes} 分钟</span>
            <span>{task.lastEventDate ? `最近 ${task.lastEventDate}` : "未开始"}</span>
          </div>
        </div>
      </Link>
      <StarButton taskId={task.id} starred={starred} className="absolute right-1 top-1" />
    </div>
  );
}
