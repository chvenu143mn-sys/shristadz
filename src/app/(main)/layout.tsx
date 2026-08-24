import { BottomNav } from "@/components/navigation/BottomNav";
import { ReferralAutoClaim } from "@/components/landing/ReferralAutoClaim";
import { PolicyUpdateManager } from "@/features/legal/PolicyUpdateManager";
import { CompareTray } from "@/components/CompareTray";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[100dvh] bg-bg text-ink">
      <ReferralAutoClaim />
      <div className="mx-auto w-full max-w-[520px]">{children}</div>
      <BottomNav />
      <CompareTray />
      <PolicyUpdateManager />
    </div>
  );
}
