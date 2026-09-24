import Link from "next/link";
import { subDays, format, isValid } from "date-fns";
import { getDb } from "@/db";
import { memosInRange } from "@/lib/services/memos";

export const dynamic = "force-dynamic";

export default async function MemosPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  // 正则拦格式 + isValid 拦日历非法串（如 9999-99-99 / 2026-02-30），不合法一律回退默认
  const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && isValid(new Date(s + "T00:00:00"));
  const to = sp.to && isDate(sp.to) ? sp.to : format(new Date(), "yyyy-MM-dd");
  const from =
    sp.from && isDate(sp.from)
      ? sp.from
      : format(subDays(new Date(to + "T00:00:00"), 6), "yyyy-MM-dd");
  const list = memosInRange(getDb(), from, to);

  const byDate = new Map<string, typeof list>();
  for (const m of list) {
    const arr = byDate.get(m.eventDate) ?? [];
    arr.push(m);
    byDate.set(m.eventDate, arr);
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">🗒 Memo 时间线</h1>
      <form method="get" className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm text-gray-500">从</label>
        <input type="date" name="from" defaultValue={from}
          className="rounded-[10px] border border-orange-200 px-2 py-1.5 text-sm" />
        <label className="text-sm text-gray-500">到</label>
        <input type="date" name="to" defaultValue={to}
          className="rounded-[10px] border border-orange-200 px-2 py-1.5 text-sm" />
        <button type="submit"
          className="rounded-[10px] bg-orange-100 px-4 py-1.5 text-sm text-orange-700 hover:bg-orange-200">
          筛选
        </button>
      </form>
      {byDate.size === 0 ? (
        <p className="py-12 text-center text-gray-400">该时间段还没有学习记录</p>
      ) : (
        [...byDate.entries()].map(([date, items]) => (
          <section key={date} className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-2 text-xs font-medium text-gray-500">
              {date} · 共 {items.reduce((s, m) => s + (m.durationMin ?? 0), 0)} 分钟
            </h2>
            <ul className="space-y-1.5 border-l-2 border-orange-100 pl-4">
              {items.map((m) => (
                <li key={m.id} className="flex gap-2 text-sm">
                  <span className="w-32 shrink-0 truncate text-gray-500" title={m.taskTitle}>{m.taskTitle}</span>
                  <span className="flex-1 text-gray-800">
                    {m.memo ?? <span className="text-gray-300">（无 memo）</span>}
                  </span>
                  {m.durationMin != null && <span className="text-xs text-gray-400">{m.durationMin}min</span>}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <p className="text-center text-xs text-gray-400">
        <Link href="/memos" className="hover:text-gray-500">重置为最近 7 天</Link>
      </p>
    </main>
  );
}
