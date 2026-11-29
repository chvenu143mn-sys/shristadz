import { noindexMetadata } from "@/lib/seo";

import { Suspense } from "react";
import { SearchNext } from "@/features/search/SearchNext";
import { LoadingState } from "@/components/states/LoadingState";
import { colors as C } from "@/design-system";

export const metadata = noindexMetadata("Search results");

export default function SearchResultsPage() {
  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <Suspense fallback={<LoadingState variant="grid" />}>
        <SearchNext />
      </Suspense>
    </div>
  );
}
