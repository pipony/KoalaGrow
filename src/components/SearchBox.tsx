"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
      className="flex items-center"
      role="search"
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="搜索任务/子任务/memo…"
        className="w-44 rounded-l-[10px] border border-orange-200 px-2 py-1 text-sm focus:border-orange-600 focus:outline-none sm:w-56"
      />
      <button type="submit" className="rounded-r-[10px] border border-l-0 border-orange-200 bg-white px-2 py-1 text-sm text-gray-500 hover:bg-orange-50">
        🔍
      </button>
    </form>
  );
}
