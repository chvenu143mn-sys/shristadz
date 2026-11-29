import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { FeedbackClient } from "./FeedbackClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Send feedback");

export default async function FeedbackPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <FeedbackClient />;
}
