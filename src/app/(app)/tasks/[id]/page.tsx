import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { getTaskDetail } from "@/lib/services/tasks";
import { getActiveTimer } from "@/lib/services/timers";
import { NotFoundError } from "@/lib/errors";
import TaskBasicInfo from "@/components/TaskBasicInfo";
import CopyButton from "@/components/CopyButton";
import StartTimerButton from "@/components/StartTimerButton";
import NotesEditor from "@/components/NotesEditor";
import SubtaskList from "@/components/SubtaskList";
import ResourceList from "@/components/ResourceList";
import EventTimeline from "@/components/EventTimeline";

export const dynamic = "force-dynamic";

export default async function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let detail;
  try {
    detail = getTaskDetail(getDb(), Number(id));
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const timer = getActiveTimer(getDb());

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <Link href="/tasks" className="text-sm text-gray-500 hover:text-gray-800">← 学习池</Link>
      {/* key 只用 task.id（稳定，不含 updatedAt）：既防跨任务复用旧 state，又避免兄弟保存后 updatedAt 变化导致重挂载丢草稿 */}
      <TaskBasicInfo key={`info-${detail.task.id}`} task={detail.task} days={detail.days} />
      <div className="flex justify-end">
        <CopyButton data={{ task: detail.task, subtasks: detail.subtasks, resources: detail.resources, events: detail.events }} />
      </div>
      <StartTimerButton key={`timer-${detail.task.id}`} taskId={detail.task.id} activeTimer={timer} />
      <NotesEditor key={`notes-${detail.task.id}`} taskId={detail.task.id} field="notes"
        initialNotes={detail.task.notes} updatedAt={detail.task.updatedAt}
        title="📝 学习笔记" placeholder="记录学习细节、代码片段、命令、踩坑……（支持 Markdown）" />
      <NotesEditor key={`q-${detail.task.id}`} taskId={detail.task.id} field="questions"
        initialNotes={detail.task.questions} updatedAt={detail.task.updatedAt}
        title="❓ 卡壳与待推进（？）" placeholder="现在卡在哪里？想问 AI 什么？写在这里，首页会汇总" />
      <SubtaskList taskId={detail.task.id} initial={detail.subtasks} />
      <ResourceList taskId={detail.task.id} initial={detail.resources} />
      <EventTimeline taskId={detail.task.id} initial={detail.events} />
    </main>
  );
}
