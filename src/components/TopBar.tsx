import Link from "next/link";
import LogoutButton from "./LogoutButton";
import SearchBox from "./SearchBox";

export default function TopBar() {
  return (
    <header className="border-b border-orange-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold">🐨 KoalaGrow</Link>
          <nav className="flex gap-4 text-sm text-gray-600">
            <Link href="/" className="hover:text-gray-800">首页</Link>
            <Link href="/tasks" className="hover:text-gray-800">学习池</Link>
            <Link href="/questions" className="hover:text-gray-800">问题</Link>
            <Link href="/memos" className="hover:text-gray-800">Memo</Link>
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <SearchBox />
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
