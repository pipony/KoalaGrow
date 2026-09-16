import BottomNav from "@/components/BottomNav";
import TopBar from "@/components/TopBar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-orange-50">
      <TopBar />
      <div className="flex-1">{children}</div>
      {/* 给固定定位的 BottomNav 让位（手机端；桌面端无底部栏） */}
      <div aria-hidden className="h-[calc(4.5rem+env(safe-area-inset-bottom))] sm:hidden" />
      <BottomNav />
    </div>
  );
}
