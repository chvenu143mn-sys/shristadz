import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/routes";
import { isCreatorRole } from "@/lib/flow/state";

export const dynamic = "force-dynamic";

export default async function UploadLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAuth();
  if (!isCreatorRole(user.role)) redirect("/become-creator");
  return <>{children}</>;
}
