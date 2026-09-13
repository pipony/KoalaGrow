"use client";

import { useState } from "react";
import { taskToMarkdown, taskToJson, type TaskDetailData } from "@/lib/copy";

export default function CopyButton({ data }: { data: TaskDetailData }) {
  const [format, setFormat] = useState<"md" | "json">("md");
  const [state, setState] = useState<"idle" | "done">("idle");

  async function copy() {
    const text = format === "md" ? taskToMarkdown(data) : taskToJson(data);
    await navigator.clipboard.writeText(text);
    setState("done");
    setTimeout(() => setState("idle"), 1500);
  }

  return (
    <div className="flex items-center gap-1">
      <div className="flex overflow-hidden rounded-lg border border-gray-200 text-xs">
        <button
          onClick={() => setFormat("md")}
          className={`px-2 py-1 ${format === "md" ? "bg-gray-900 text-white" : "bg-white text-gray-500"}`}
        >
          MD
        </button>
        <button
          onClick={() => setFormat("json")}
          className={`px-2 py-1 ${format === "json" ? "bg-gray-900 text-white" : "bg-white text-gray-500"}`}
        >
          JSON
        </button>
      </div>
      <button
        onClick={copy}
        className="rounded-lg border border-gray-200 px-3 py-1 text-xs text-gray-600 hover:bg-gray-50"
      >
        {state === "done" ? "已复制 ✓" : "复制任务"}
      </button>
    </div>
  );
}
