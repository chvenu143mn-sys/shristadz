import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";

export const metadata = noindexMetadata("Preferences");

export default function ProfilePreferencesPage() {
  redirect("/settings/account");
}
