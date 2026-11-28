import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { mapNotificationDetail, type RawNotification } from "../notification";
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
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/activity/${id}`)}`);

  const { data, error } = await supabase.rpc("get_notification_detail", { p_id: id });
  if (error) throw error;

  const row = data as RawNotification | null;
  if (!row || row.id !== id) notFound();

  // Read state is persisted by the client after hydration: a server component
  // render must not write, and a direct deep link (push notification) has no
  // other path to flip the row.
  return <ActivityDetailClient detail={mapNotificationDetail(row)} />;
}
