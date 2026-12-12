"use client";

import { ArrowLeft } from "lucide-react";
import type { Sort } from "../CommentsClient";

export function CommentsTopbar({
  onBack,
  total,
  sort,
  onSortChange,
}: {
  onBack: () => void;
  total: number;
  sort: Sort;
  onSortChange: (sort: Sort) => void;
}) {
  return (
    <>
      <header className="vp-topbar">
        <span className="vp-topbar-left">
          <button type="button" className="vp-backbtn" onClick={onBack} aria-label="Back">
            <ArrowLeft aria-hidden="true" />
          </button>
          <h1 className="vp-topbar-title">Comments</h1>
        </span>
      </header>
      <div className="vp-cm-head">
        <span className="vp-cm-head__t">
          {total} {total === 1 ? "comment" : "comments"}
        </span>
        <button
          type="button"
          className="vp-cm-sort"
          onClick={() => onSortChange(sort === "top" ? "newest" : "top")}
          aria-label={`Sort: ${sort === "top" ? "Top first" : "Newest first"}. Tap to change.`}
        >
          {sort === "top" ? "Top first" : "Newest first"}
          <span className="vp-cm-caret" aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
