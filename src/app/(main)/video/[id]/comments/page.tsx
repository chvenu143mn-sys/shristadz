import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidGuid } from "@/lib/validate";
import { CommentsClient } from "./CommentsClient";

export default async function CommentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidGuid(id)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_video_detail", { p_video_id: id });

  // A failed lookup is a server error, not a deleted video - throw so the
  // video segment error boundary offers a retry instead of a false 404.
  if (error) throw new Error(`get_video_detail failed: ${error.message}`);

  if (!data) notFound();

  return <CommentsClient />;
}
