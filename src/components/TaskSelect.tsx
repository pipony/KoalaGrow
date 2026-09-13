"use client";

import { useEffect, useRef, useState } from "react";

export default function TaskSelect({
  tasks, value, onChange,
}: { tasks: { id: number; title: string }[]; value: number; onChange: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = tasks.find((t) => t.id === value);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-44 items-center justify-between gap-1 rounded-[10px] border border-orange-200 bg-white px-3 py-2 text-sm text-gray-800 hover:border-orange-300 focus:border-orange-600 focus:outline-none"
      >
        <span className="truncate">{selected ? selected.title : "选择任务"}</span>
        <span className={`text-xs text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      {open && (
        <div role="listbox" className="absolute z-20 mt-1 max-h-56 w-56 overflow-y-auto rounded-[10px] border border-orange-200 bg-white py-1 shadow-lg">
          {tasks.length === 0 && <p className="px-3 py-2 text-sm text-gray-500">先去学习池建任务</p>}
          {tasks.map((t) => (
            <button
              key={t.id}
              type="button"
              role="option"
              aria-selected={t.id === value}
              onClick={() => { onChange(t.id); setOpen(false); }}
              className={`block w-full truncate px-3 py-1.5 text-left text-sm hover:bg-orange-50 ${t.id === value ? "bg-orange-50 font-medium text-orange-700" : "text-gray-800"}`}
            >
              {t.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
