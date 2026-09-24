import BottomNav from "@/components/BottomNav";
import TopBar from "@/components/TopBar";
import TimerTabTitle from "@/components/TimerTabTitle";
import AutoRefresh from "@/components/AutoRefresh";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-orange-50">
      {/* 全局无 UI 行为组件：计时中标题显示 xxmin；隔夜标签页自动拉新 */}
      <TimerTabTitle />
      <AutoRefresh />
      <TopBar />
      <div className="flex-1">{children}</div>
      {/* 给固定定位的 BottomNav 让位（手机端；桌面端无底部栏） */}
      <div aria-hidden className="h-[calc(4.5rem+env(safe-area-inset-bottom))] sm:hidden" />
      <BottomNav />
    </div>
  );
}
