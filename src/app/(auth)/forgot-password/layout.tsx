import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("Forgot password");

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
