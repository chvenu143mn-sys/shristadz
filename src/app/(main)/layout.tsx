import { SideNav } from "@/components/navigation/BottomNav";
import { AppBadge } from "@/components/pwa/AppBadge";
import { ReferralAutoClaim } from "@/components/landing/ReferralAutoClaim";
import { PolicyUpdateManager } from "@/features/legal/PolicyUpdateManager";
import "@/features/shell/shell.css";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sh-root">
      <ReferralAutoClaim />
      <SideNav />
      <div className="sh-main">{children}</div>
      <AppBadge />
      <PolicyUpdateManager />
    </div>
  );
}
