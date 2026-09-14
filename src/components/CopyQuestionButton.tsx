"use client";

import { useState } from "react";

// /questions 单卡复制：只复制本任务的问题块（标题 + 内容），格式与 CopyAllQuestionsButton 的单条目一致
export default function CopyQuestionButton({ title, questions }: { title: string; questions: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(`## ${title}\n\n${questions}\n`);
          setState("done");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 1500);
      }}
      className={`rounded-[10px] border px-2 py-1 text-xs ${
        state === "failed"
          ? "border-red-300 text-red-600"
          : "border-orange-200 text-gray-500 hover:border-orange-300 hover:text-orange-700"
      }`}
    >
      <span aria-live="polite">{state === "done" ? "已复制 ✓" : state === "failed" ? "复制失败" : "复制"}</span>
    </button>
  );
}
