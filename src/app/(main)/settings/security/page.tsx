import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { SecurityClient } from "./SecurityClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Security settings");

export default async function SecuritySettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // OAuth-only accounts have no password to change.
  const hasPasswordIdentity = (user.auth?.identities ?? []).some(
    (i) => i.provider === "email" || i.identityProvider === "email"
  );
  const isGoogleOnly =
    !hasPasswordIdentity && (user.auth?.appProvider ?? "") === "google";

  return <SecurityClient isGoogleOnly={isGoogleOnly} />;
}
