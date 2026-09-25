import { Suspense } from "react";
import { HashtagExploreNext } from "@/features/hashtags/HashtagExploreNext";

export const dynamic = "force-dynamic";

export default async function HashtagsPage() {
  return (
    <Suspense fallback={null}>
      <HashtagExploreNext />
    </Suspense>
  );
}
