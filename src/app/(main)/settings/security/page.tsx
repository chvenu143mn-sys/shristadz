import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { SecurityClient } from "./SecurityClient";

export const dynamic = "force-dynamic";

export default async function SecuritySettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  // OAuth-only accounts have no password to change.
  const hasPasswordIdentity = (authData?.user?.identities ?? []).some(
    (i) => i.provider === "email" || i.identity_data?.provider === "email"
  );
  const isGoogleOnly =
    !hasPasswordIdentity && (authData?.user?.app_metadata?.provider ?? "") === "google";

  return <SecurityClient isGoogleOnly={isGoogleOnly} />;
}
