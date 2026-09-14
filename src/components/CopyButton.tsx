"use client";

import { useState } from "react";
import { taskToMarkdown, taskToJson, type TaskDetailData } from "@/lib/copy";

export default function CopyButton({ data }: { data: TaskDetailData }) {
  const [format, setFormat] = useState<"md" | "json">("md");
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");

  async function copy() {
    const text = format === "md" ? taskToMarkdown(data) : taskToJson(data);
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 1500);
  }

  return (
    <div className="flex items-center gap-1">
      <div className="flex overflow-hidden rounded-[10px] border border-orange-200 text-xs">
        <button
          onClick={() => setFormat("md")}
          aria-pressed={format === "md"}
          className={`px-2 py-1 ${format === "md" ? "bg-orange-500 text-white" : "bg-white text-gray-500"}`}
        >
          MD
        </button>
        <button
          onClick={() => setFormat("json")}
          aria-pressed={format === "json"}
          className={`px-2 py-1 ${format === "json" ? "bg-orange-500 text-white" : "bg-white text-gray-500"}`}
        >
          JSON
        </button>
      </div>
      <button
        onClick={copy}
        className={`rounded-[10px] border border-orange-200 px-3 py-1 text-xs ${state === "failed" ? "text-red-600" : "text-gray-600"} hover:bg-orange-50`}
      >
        <span aria-live="polite">{state === "done" ? "已复制 ✓" : state === "failed" ? "复制失败" : "复制任务"}</span>
      </button>
    </div>
  );
}
