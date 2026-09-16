import Link from "next/link";
import LogoutButton from "./LogoutButton";
import SearchBox from "./SearchBox";

export default function TopBar() {
  return (
    <header className="border-b border-orange-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="shrink-0 text-lg font-bold">🐨 KoalaGrow</Link>
          {/* 手机端导航在底部 BottomNav，这里只在 sm 及以上显示 */}
          <nav className="hidden gap-4 text-sm text-gray-600 sm:flex">
            <Link href="/" className="hover:text-gray-800">首页</Link>
            <Link href="/tasks" className="hover:text-gray-800">学习池</Link>
            <Link href="/questions" className="hover:text-gray-800">问题</Link>
            <Link href="/memos" className="hover:text-gray-800">Memo</Link>
          </nav>
        </div>
        <div className="flex min-w-0 items-center justify-end gap-4">
          <SearchBox />
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
