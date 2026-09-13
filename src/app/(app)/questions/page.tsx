import Link from "next/link";
import { getDb } from "@/db";
import { openQuestions } from "@/lib/services/questions";
import CopyAllQuestionsButton from "@/components/CopyAllQuestionsButton";
import CopyQuestionButton from "@/components/CopyQuestionButton";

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
          <section key={q.taskId} className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <Link href={`/tasks/${q.taskId}`} className="font-semibold text-orange-700 hover:underline">
                {q.title}
              </Link>
              <CopyQuestionButton title={q.title} questions={q.questions} />
            </div>
            <ul className="space-y-1.5">
              {q.questions.split("\n").map((s) => s.trim()).filter(Boolean).map((line, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="text-amber-600">?</span>
                  <span className="flex-1 text-gray-800">{line}</span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </main>
  );
}
