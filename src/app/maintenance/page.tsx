import type { Metadata } from "next";
import { Wrench } from "lucide-react";

import { MaintenanceActionLink } from "./MaintenanceActionLink";
import "@/features/static/static.css";
import { getMaintenanceMessage } from "@/lib/maintenance-message";

// The middleware rewrites live traffic here while maintenance mode is on. A
// static page would freeze the operator's message at build time, so this must
// be rendered per request.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Under maintenance",
  description: "Getnayi is temporarily unavailable for maintenance. Please try again shortly.",
  robots: { index: false, follow: false },
};

export default async function MaintenancePage() {
  const message = await getMaintenanceMessage();

  return (
    <div className="stc-root stc-root--plain">
      <div className="stc-fs">
        <span className="stc-fsIcon stc-fsIcon--accent">
          <Wrench size={22} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1>Getnayi is under maintenance</h1>
        <p>{message}</p>
        <div className="stc-fsActs">
          <MaintenanceActionLink href="/feed" className="stc-btn stc-btn--accent stc-btn--block">
            Try again
          </MaintenanceActionLink>
          <MaintenanceActionLink href="/" className="stc-btn stc-btn--ghost stc-btn--block">
            Go home
          </MaintenanceActionLink>
        </div>
        <p className="stc-fsNote">If this persists, contact support@getnayi.com.</p>
      </div>
    </div>
  );
}
