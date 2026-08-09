import { requireAuth } from "@/lib/routes";

export const dynamic = "force-dynamic";

export default async function SavedLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}