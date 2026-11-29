import { noindexMetadata } from "@/lib/seo";

export const metadata = noindexMetadata("Followers");

export default function FollowersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
