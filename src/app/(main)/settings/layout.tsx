import { requireAuth } from "@/lib/routes";

export const dynamic = "force-dynamic";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}