"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  // 手机端输入框窄，长占位文案会截断，换短的（sm 断点与顶部导航一致）
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
      className="flex min-w-0 flex-1 items-center sm:flex-none"
      role="search"
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        suppressHydrationWarning
        placeholder={wide ? "搜索任务/子任务/memo…" : "搜索…"}
        className="w-full min-w-0 rounded-l-[10px] border border-orange-200 px-2 py-1 text-sm focus:border-orange-600 focus:outline-none sm:w-56"
      />
      <button type="submit" className="shrink-0 rounded-r-[10px] border border-l-0 border-orange-200 bg-white px-2 py-1 text-sm text-gray-500 hover:bg-orange-50">
        🔍
      </button>
    </form>
  );
}
