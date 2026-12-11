"use client";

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
    <header className="vp-cm-topbar">
      <span className="vp-cm-topbar-left">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 44,
            height: 44,
            border: 0,
            borderRadius: "var(--radius-full)",
            background: "transparent",
            color: "var(--vp-ink-2)",
            cursor: "pointer",
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <span className="vp-cm-title">Comments {total}</span>
      </span>
      <span className="vp-cm-sort">
        {(
          [
            { id: "top", label: "Top" },
            { id: "newest", label: "Newest" },
          ] as const
        ).map((o) => {
          const active = sort === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onSortChange(o.id)}
              aria-pressed={active}
              className={`vp-cm-sortbtn ${active ? "vp-cm-sortbtn--active" : ""}`}
            >
              {o.label}
            </button>
          );
        })}
      </span>
    </header>
  );
}
