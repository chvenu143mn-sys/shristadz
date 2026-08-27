import { BottomNav } from "@/components/navigation/BottomNav";
import { ReferralAutoClaim } from "@/components/landing/ReferralAutoClaim";
import { PolicyUpdateManager } from "@/features/legal/PolicyUpdateManager";
import { CompareTray } from "@/components/CompareTray";
import "@/features/shell/shell.css";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sh-root">
      <ReferralAutoClaim />
      <div className="sh-main">{children}</div>
      <BottomNav />
      <CompareTray />
      <PolicyUpdateManager />
    </div>
  );
}
