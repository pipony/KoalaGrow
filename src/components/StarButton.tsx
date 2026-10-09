"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

/** 星标开关：叠加在卡片/详情头部上，乐观翻转 + refresh 同步服务端高亮与排序 */
export default function StarButton({
  taskId, starred, className = "",
}: { taskId: number; starred: boolean; className?: string }) {
  const router = useRouter();
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  // prop 追上（refresh 送达/他端改动）后清除乐观覆盖；不清除会导致成功后回闪旧值
  const [prevStarred, setPrevStarred] = useState(starred);
  if (prevStarred !== starred) {
    setPrevStarred(starred);
    setOptimistic(null);
  }
  const [busy, setBusy] = useState(false);
  const on = optimistic ?? starred;

  async function toggle(e: React.MouseEvent) {
    // 卡片整体是 Link，先拦下导航
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setOptimistic(!on);
    setBusy(true);
    try {
      await api(`/api/tasks/${taskId}/star`, { method: "POST", body: JSON.stringify({ starred: !on }) });
      // 成功路径不置 null：乐观值保持到 refresh 送达、上面 prop 同步再清除
      router.refresh(); // 卡片背景高亮/首页置顶随服务端数据刷新
    } catch {
      setOptimistic(null); // 失败回滚（图标恢复原状，保持静默）
    } finally {
      setBusy(false);
    }
  }

  return (
    <button onClick={toggle} disabled={busy} aria-pressed={on}
      title={on ? "取消星标" : "星标"}
      className={`p-2.5 text-lg leading-none disabled:opacity-50 ${on ? "text-amber-500" : "text-gray-300 hover:text-amber-400"} ${className}`}>
      {on ? "★" : "☆"}
    </button>
  );
}
