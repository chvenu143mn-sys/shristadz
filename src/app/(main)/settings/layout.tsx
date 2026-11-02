import { requireAuthOrRedirect } from "@/lib/routes";

export const dynamic = "force-dynamic";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireAuthOrRedirect();
  return <>{children}</>;
}