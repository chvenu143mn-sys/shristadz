import { Suspense } from "react";
import { SearchNext } from "@/features/search/SearchNext";
import { LoadingState } from "@/components/states/LoadingState";
export default function SearchResultsPage() {
  return (
    <Suspense fallback={<LoadingState variant="grid" />}>
      <SearchNext />
    </Suspense>
  );
}
