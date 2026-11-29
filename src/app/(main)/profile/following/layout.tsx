import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("Following");

export default function FollowingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
