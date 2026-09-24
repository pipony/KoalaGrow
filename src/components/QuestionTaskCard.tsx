"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { splitQuestions, joinQuestions, type QuestionLine } from "@/lib/questions";
import CopyQuestionButton from "./CopyQuestionButton";

/** /questions 汇总页单卡：展示未解决行 + 行内【已解决】，改写含 [x] 标记的原文走 tasks PATCH 乐观锁 */
export default function QuestionTaskCard({
  taskId, title, raw, updatedAt,
}: { taskId: number; title: string; raw: string; updatedAt: string }) {
  const router = useRouter();
  const [lock, setLock] = useState(updatedAt);
  const [prevProp, setPrevProp] = useState(updatedAt);
  const [lines, setLines] = useState<QuestionLine[]>(splitQuestions(raw));
  if (updatedAt !== prevProp) {
    setPrevProp(updatedAt);
    setLock(updatedAt);
    setLines(splitQuestions(raw)); // raw 随 updatedAt 一起变，一并同步
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const unresolved = lines.filter((l) => !l.resolved);
  const unresolvedJoined = joinQuestions(unresolved);

  async function resolve(i: number) {
    if (busy) return;
    const prev = lines;
    // 从本地 lines 推导改写结果（连续解决多行时 raw prop 已过期，用它会把上一次的标记冲掉）
    const next = lines.map((l, idx) => (idx === i ? { ...l, resolved: true } : l));
    const nextRaw = joinQuestions(next);
    setLines(next); // 乐观更新
    setBusy(true); setError("");
    try {
      const res = (await api(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ questions: nextRaw, updatedAt: lock }),
      })) as { updatedAt: string };
      setLock(res.updatedAt);
      router.refresh();
    } catch (e) {
      setLines(prev); // 回滚快照
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/tasks/${taskId}`} className="font-semibold text-orange-700 hover:underline">
          {title}
        </Link>
        <CopyQuestionButton title={title} questions={unresolvedJoined} />
      </div>
      {unresolved.length === 0 ? (
        <p className="text-sm text-gray-400">都解决了 ✓</p>
      ) : (
        <ul className="space-y-1.5">
          {lines.map((l, i) =>
            l.resolved ? null : (
              <li key={`${i}-${l.text}`} className="flex items-start gap-2 text-sm">
                <span className="text-amber-600">?</span>
                <span className="flex-1 text-gray-800">{l.text}</span>
                <button onClick={() => resolve(i)} disabled={busy}
                  className="rounded-[10px] bg-orange-100 px-2 py-0.5 text-xs text-orange-700 hover:bg-orange-200 disabled:opacity-50">已解决</button>
              </li>
            ),
          )}
        </ul>
      )}
      {error && <p className="text-sm text-red-600">{error} <button className="underline" onClick={() => router.refresh()}>刷新</button></p>}
    </section>
  );
}
