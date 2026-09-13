import TopBar from "@/components/TopBar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-orange-50">
      <TopBar />
      {children}
    </div>
  );
}
