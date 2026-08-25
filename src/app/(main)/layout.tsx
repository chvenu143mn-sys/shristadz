import { BottomNav } from "@/components/navigation/BottomNav";
import { ReferralAutoClaim } from "@/components/landing/ReferralAutoClaim";
import { PolicyUpdateManager } from "@/features/legal/PolicyUpdateManager";
import { CompareTray } from "@/components/CompareTray";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-bg text-ink">
      <ReferralAutoClaim />
      <div className="mx-auto w-full max-w-[520px] pb-[calc(64px+env(safe-area-inset-bottom)+16px)] md:pb-0">{children}</div>
      <BottomNav />
      <CompareTray />
      <PolicyUpdateManager />
    </div>
  );
}
