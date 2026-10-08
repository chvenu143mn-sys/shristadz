import { redirect } from "next/navigation";
import { requireAuthOrRedirect } from "@/lib/routes";
import { hasCreatorCapability } from "@/lib/entitlements";

export const dynamic = "force-dynamic";

export default async function UploadLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAuthOrRedirect();
  if (!(await hasCreatorCapability(user.id, user.role))) redirect("/become-creator");
  return <>{children}</>;
}
