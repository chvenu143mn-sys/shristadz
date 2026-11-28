import { headers } from "next/headers";
import { SideNav } from "@/components/navigation/BottomNav";
import { LegalFooter } from "@/components/navigation/LegalFooter";
import { AppBadge } from "@/components/pwa/AppBadge";
import { ReferralAutoClaim } from "@/components/landing/ReferralAutoClaim";
import { PolicyUpdateManager } from "@/features/legal/PolicyUpdateManager";
import { enforceFlow } from "@/lib/flow/server";
import { shouldShowLegalFooter } from "@/lib/legal-footer";
import "@/features/shell/shell.css";

export const dynamic = "force-dynamic";

/**
 * Single enforcement point for the (main) surface.
 *
 * Before this, the layout had no flow gate at all: required onboarding was a
 * localStorage flag, so any authenticated user could walk straight into the app
 * without completing it. Enforcement now happens once, here, against the
 * authoritative server state  -  pages no longer each invent their own redirect.
 */
export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? undefined;
  await enforceFlow(pathname);

  return (
    <div className="sh-root" data-flow-guarded="1">
      <ReferralAutoClaim />
      <SideNav />
      <div className="sh-main" id="main" tabIndex={-1}>
        {children}
        {shouldShowLegalFooter(pathname) ? <LegalFooter /> : null}
      </div>
      <AppBadge />
      <PolicyUpdateManager />
    </div>
  );
}
