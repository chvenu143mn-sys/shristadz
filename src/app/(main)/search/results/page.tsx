import { noindexMetadata } from "@/lib/seo";

import { Suspense } from "react";
import { SearchNext } from "@/features/search/SearchNext";
import { LoadingState } from "@/components/states/LoadingState";
import "./results.css";

export const metadata = noindexMetadata("Search results");

export default function SearchResultsPage() {
  return (
    <div className="sr-page">
      <Suspense fallback={<LoadingState variant="grid" />}>
        <SearchNext />
      </Suspense>
    </div>
  );
}
