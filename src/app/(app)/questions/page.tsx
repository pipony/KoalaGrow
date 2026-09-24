import { getDb } from "@/db";
import { openQuestions } from "@/lib/services/questions";
import CopyAllQuestionsButton from "@/components/CopyAllQuestionsButton";
import QuestionTaskCard from "@/components/QuestionTaskCard";

export const dynamic = "force-dynamic";

export default function QuestionsPage() {
  const items = openQuestions(getDb());
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">❓ 问题汇总 · {items.length} 个任务</h1>
        <CopyAllQuestionsButton items={items} />
      </div>
      {items.length === 0 ? (
        <p className="py-16 text-center text-gray-400">没有待解决的&quot;？&quot;，去任务详情页记录卡壳点</p>
      ) : (
        items.map((q) => (
          <QuestionTaskCard key={q.taskId} taskId={q.taskId} title={q.title} raw={q.raw} updatedAt={q.updatedAt} />
        ))
      )}
    </main>
  );
}
