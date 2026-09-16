"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CircleHelp, Home, NotebookPen } from "lucide-react";

const TABS = [
  { href: "/", label: "首页", icon: Home },
  { href: "/tasks", label: "学习池", icon: BookOpen },
  { href: "/questions", label: "问题", icon: CircleHelp },
  { href: "/memos", label: "Memo", icon: NotebookPen },
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="主导航"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-orange-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={
              "relative flex flex-1 select-none flex-col items-center gap-0.5 py-2 text-[11px] " +
              (active ? "font-medium text-orange-600" : "text-gray-500")
            }
          >
            {active && (
              <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-orange-600" />
            )}
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
