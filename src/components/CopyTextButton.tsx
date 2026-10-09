"use client";

import { useState } from "react";

/** 通用剪贴板复制按钮：done/failed 状态 1.5s 复位（交互与 CopyQuestionButton 一致） */
export default function CopyTextButton({
  text, label = "复制", className, failedClassName, disabled = false,
  copiedLabel = "已复制 ✓", failedLabel = "复制失败",
}: {
  text: string;
  label?: string;
  /** 常态样式；失败态可用 failedClassName 整体替换（如实底按钮换红底） */
  className: string;
  failedClassName?: string;
  disabled?: boolean;
  copiedLabel?: string;
  failedLabel?: string;
}) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("done");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 1500);
      }}
      disabled={disabled}
      aria-live="polite"
      className={state === "failed" && failedClassName ? failedClassName : className}
    >
      {state === "done" ? copiedLabel : state === "failed" ? failedLabel : label}
    </button>
  );
}
