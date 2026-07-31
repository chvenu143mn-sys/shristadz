import { BottomNav } from "@/components/navigation/BottomNav";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[100dvh] bg-bg text-white">
      {children}
      <BottomNav />
    </div>
  );
}
