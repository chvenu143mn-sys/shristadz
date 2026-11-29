import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { LoadError } from "@/components/states/LoadError";
import { mapNotificationDetail, type RawNotification } from "../notification";
import { ActivityGuestCard } from "../ActivityGuestCard";
import { ActivityDetailClient } from "./ActivityDetailClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Activity",
  robots: { index: false, follow: false },
};

type ActivityDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ActivityDetailPage({ params }: ActivityDetailPageProps) {
  const { id } = await params;
  if (!isValidGuid(id)) notFound();

  const supabase = await createClient();
  const user = await getCurrentUser(supabase);
  if (!user) {
    // Same guest contract as the list: a sign-in card, not a bounce to /login
    // (a push tap from a signed-out browser must explain itself in place).
    return (
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px" }}>
        <ActivityGuestCard redirectTo={`/activity/${id}`} />
      </div>
    );
  }

  const { data, error } = await supabase.rpc("get_notification_detail", { p_id: id });
  if (error) {
    // A push tap on a temporarily unavailable row must offer retry, not a 500.
    console.error("[activity] detail load failed:", error.message);
    return (
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px" }}>
        <LoadError
          title="Couldn't load this activity"
          description="Something went wrong while fetching this item. Check your connection and try again."
          compact
        />
      </div>
    );
  }

  const row = data as RawNotification | null;
  if (!row || row.id !== id) notFound();

  // Read state is persisted by the client after hydration: a server component
  // render must not write, and a direct deep link (push notification) has no
  // other path to flip the row.
  return <ActivityDetailClient detail={mapNotificationDetail(row)} />;
}
