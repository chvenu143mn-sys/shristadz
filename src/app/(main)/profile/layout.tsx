import { requireAuth } from "@/lib/routes";

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}