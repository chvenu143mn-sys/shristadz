import { requireAuth } from "@/lib/routes";

export const dynamic = "force-dynamic";

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}