import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("Reset password");

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
