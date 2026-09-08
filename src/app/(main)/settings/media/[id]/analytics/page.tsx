import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { VideoAnalyticsView, type VideoAnalytics } from "@/features/analytics/VideoAnalyticsView";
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
          <a href="/settings/media" aria-label="Back" className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </a>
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
          <VideoAnalyticsView analytics={data as VideoAnalytics} />
        )}
      </div>
    </div>
  );
}
