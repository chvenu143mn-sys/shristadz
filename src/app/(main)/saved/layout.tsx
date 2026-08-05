import { requireAuth } from "@/lib/routes";

export default async function SavedLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}