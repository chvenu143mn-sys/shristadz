import { Suspense } from "react";
import { SearchNext } from "@/features/search/SearchNext";
import { LoadingState } from "@/components/states/LoadingState";
import { colors as C } from "@/design-system";
export default function SearchResultsPage() {
  return (
    <div style={{ maxWidth: 1280, margin: "0 auto", padding: "24px 20px 80px", color: C.ink }}>
      <Suspense fallback={<LoadingState variant="grid" />}>
        <SearchNext />
      </Suspense>
    </div>
  );
}
