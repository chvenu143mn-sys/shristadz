import { BottomNav } from "@/components/navigation/BottomNav";
import { PolicyUpdateManager } from "@/features/legal/PolicyUpdateManager";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[100dvh] bg-bg text-ink">
      <div className="mx-auto w-full max-w-[520px]">
        {children}
      </div>
      <BottomNav />
      <PolicyUpdateManager />
    </div>
  );
}
