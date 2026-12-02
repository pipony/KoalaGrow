"use client";

import { useState } from "react";
import { allQuestionsMarkdown } from "@/lib/questions";
import type { TaskQuestions } from "@/lib/services/questions";

export default function CopyAllQuestionsButton({ items }: { items: TaskQuestions[] }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(allQuestionsMarkdown(items));
          setState("done");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 1500);
      }}
      disabled={items.length === 0}
      className={`rounded-[10px] px-4 py-1.5 text-sm text-white hover:bg-orange-600 disabled:opacity-50 ${state === "failed" ? "bg-red-600" : "bg-orange-500"}`}
    >
      <span aria-live="polite">{state === "done" ? "已复制 ✓" : state === "failed" ? "复制失败" : "复制全部（问 AI）"}</span>
    </button>
  );
}
