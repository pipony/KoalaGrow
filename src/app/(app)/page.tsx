import Link from "next/link";
import { format } from "date-fns";
import { zhCN } from "date-fns/locale";
import { getDb } from "@/db";
import { listTasks } from "@/lib/services/tasks";
import { todayStats, poolCounts, continueLearning } from "@/lib/services/stats";
import { getActiveTimer } from "@/lib/services/timers";
import { openQuestions } from "@/lib/services/questions";
import QuickMemo from "@/components/QuickMemo";
import TimerCard from "@/components/TimerCard";
import Heatmap from "@/components/Heatmap";
import { heatmapDays } from "@/lib/services/heatmap";

export const dynamic = "force-dynamic";

const POOL: { key: string; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "planned", label: "Planned" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "paused", label: "Paused" },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return "夜深了";
  if (h < 12) return "早上好";
  if (h < 18) return "下午好";
  return "晚上好";
}

export default function HomePage() {
  const db = getDb();
  const today = format(new Date(), "yyyy-MM-dd");
  const stats = todayStats(db, today);
  const pool = poolCounts(db);
  const continuing = continueLearning(db, 3);
  const activeTasks = listTasks(db)
    .filter((t) => t.status !== "completed")
    .map((t) => ({ id: t.id, title: t.title }));
  const days = heatmapDays(db, today, 52);
  const timer = getActiveTimer(db);
  const questions = openQuestions(db);

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <section className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">{greeting()}</h1>
        <span className="text-gray-500">{format(new Date(), "M月d日 EEEE", { locale: zhCN })}</span>
      </section>

      <TimerCard initialTimer={timer} />

      <section className="rounded-xl bg-white p-8 text-center shadow-sm">
        <div className="text-5xl font-bold text-gray-900">
          {stats.minutes}
          <span className="ml-1 text-lg font-normal text-gray-400">min</span>
        </div>
        <div className="mt-1 text-sm text-gray-500">今日学习</div>
      </section>

      <QuickMemo tasks={activeTasks} />

      <Heatmap days={days} />

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">🔥 继续学习</h2>
        {continuing.length === 0 ? (
          <p className="text-sm text-gray-400">没有进行中的任务，去学习池开始一个吧</p>
        ) : (
          <ul className="space-y-2">
            {continuing.map((t) => (
              <li key={t.id}>
                <Link href={`/tasks/${t.id}`} className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-gray-50">
                  <span className="font-medium">{t.title}</span>
                  <span className="text-xs text-gray-400">
                    {t.lastEventDate ? `最近 ${t.lastEventDate}` : "还没学过"} · 累计 {t.days} 天
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">🗒 今日 Memo</h2>
        {stats.events.filter((e) => e.memo).length === 0 ? (
          <p className="text-sm text-gray-400">今天还没有 memo</p>
        ) : (
          <ul className="space-y-2">
            {stats.events.filter((e) => e.memo).map((e) => (
              <li key={e.id} className="flex gap-2 text-sm">
                <span className="w-20 shrink-0 text-gray-400">{e.taskTitle}</span>
                <span className="flex-1 text-gray-800">{e.memo}</span>
                {e.durationMin != null && <span className="text-xs text-gray-400">{e.durationMin}min</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">❓ 未解决的问题</h2>
        {questions.length === 0 ? (
          <p className="text-sm text-gray-400">没有卡壳的问题，继续保持</p>
        ) : (
          <>
            <ul className="space-y-2">
              {questions.slice(0, 2).map((q) => (
                <li key={q.taskId} className="flex gap-2 text-sm">
                  <span className="w-32 shrink-0 truncate text-gray-400">{q.title}</span>
                  <span className="flex-1 truncate text-gray-800">{q.questions.split("\n")[0]}</span>
                </li>
              ))}
            </ul>
            <Link href="/questions" className="mt-2 inline-block text-xs text-blue-700 hover:underline">
              全部 {questions.length} 个任务的问题 →
            </Link>
          </>
        )}
      </section>

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">📚 学习池</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {POOL.map((p) => (
            <Link key={p.key} href={`/tasks?status=${p.key}`}
              className="rounded-lg border border-gray-100 p-3 text-center hover:border-gray-300">
              <div className="text-xl font-bold">{pool[p.key as keyof typeof pool]}</div>
              <div className="mt-0.5 text-xs text-gray-500">{p.label}</div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
