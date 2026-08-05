import { requireAuth } from "@/lib/routes";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}