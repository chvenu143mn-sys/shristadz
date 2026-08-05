import { requireAuth } from "@/lib/routes";

export default async function UploadLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}