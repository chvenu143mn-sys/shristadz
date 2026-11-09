import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { canViewAnalytics } from "@/lib/entitlements";
import { VideoAnalyticsV2 } from "@/features/analytics/VideoAnalyticsV2";
import type { VideoAnalytics } from "@/features/analytics/VideoAnalyticsView";
import { BackAnchor } from "@/components/navigation/BackAnchor";
import { colors } from "@/design-system";
import "@/features/settings/settings.css";

export const dynamic = "force-dynamic";

export default async function VideoAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;

  // Analytics is a paid entitlement, enforced server-side. Rendered as an
  // upgrade prompt rather than a redirect so the creator understands why.
  if (!(await canViewAnalytics(user.id))) {
    return (
      <div className="st-root">
        <header className="st-topbar">
          <div className="st-topbar-left">
            <BackAnchor href="/settings/media" label="Back" className="st-backbtn">
              <ChevronLeft size={22} strokeWidth={2} />
            </BackAnchor>
            <h1 className="st-topbar-title">Video analytics</h1>
          </div>
        </header>

        <div className="st-shell" style={{ paddingTop: 16, paddingBottom: 24 }}>
          <section className="st-card">
            <div className="st-card-pad" style={{ textAlign: "center" }}>
              <span
                aria-hidden
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 56,
                  height: 56,
                  borderRadius: 999,
                  border: "1px solid var(--color-line)",
                  color: "var(--color-ink2)",
                  marginBottom: 14,
                }}
              >
                <Lock size={22} strokeWidth={1.75} />
              </span>
              <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Analytics is a Pro feature</p>
              <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--color-ink3)", lineHeight: 1.5 }}>
                See views, watch-through, product opens and store clicks for every video you post.
              </p>
              <Link
                href="/settings/billing"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: 180,
                  height: 44,
                  marginTop: 18,
                  borderRadius: 999,
                  background: "var(--color-accent-cta)",
                  color: colors.ink,
                  fontSize: 13,
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                See plans
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_video_analytics", { p_video_id: id });

  if (error) {
    console.error("[settings/media analytics]", error.message);
  }

  if (!error && !data) redirect("/settings/media");

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <BackAnchor href="/settings/media" label="Back" className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </BackAnchor>
          <h1 className="st-topbar-title">Video analytics</h1>
        </div>
      </header>

      <div className="st-shell" style={{ paddingTop: 16, paddingBottom: 24 }}>
        {error || !data ? (
          <section className="st-card">
            <div className="st-card-pad">
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Couldn&apos;t load analytics</p>
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "rgba(255,255,255,.48)" }}>
                Try again in a bit.
              </p>
            </div>
          </section>
        ) : (
          <VideoAnalyticsV2 analytics={data as VideoAnalytics} />
        )}
      </div>
    </div>
  );
}
