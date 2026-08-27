import { Suspense } from "react";
import { SearchNext } from "@/features/search/SearchNext";
export default function SearchResultsPage() {
  return (
    <Suspense fallback={null}>
      <SearchNext />
    </Suspense>
  );
}
