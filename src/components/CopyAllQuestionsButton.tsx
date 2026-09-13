"use client";

import { useState } from "react";
import type { TaskQuestions } from "@/lib/services/questions";

export function allQuestionsMarkdown(items: TaskQuestions[]): string {
  const lines = ["# 待解决问题", ""];
  for (const q of items) {
    lines.push(`## ${q.title}`, "", q.questions, "");
  }
  return lines.join("\n");
}

export default function CopyAllQuestionsButton({ items }: { items: TaskQuestions[] }) {
  const [state, setState] = useState<"idle" | "done">("idle");
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(allQuestionsMarkdown(items));
        setState("done");
        setTimeout(() => setState("idle"), 1500);
      }}
      disabled={items.length === 0}
      className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
    >
      {state === "done" ? "已复制 ✓" : "复制全部（问 AI）"}
    </button>
  );
}
