"use client";

import { ArrowDownRight, ArrowUpRight, BarChart3 } from "lucide-react";
import type { Delta } from "@/lib/analytics/derive";

export function DeltaSpan({ d }: { d: Delta | undefined }) {
  if (!d) return <span className="wk-kpiDelta" />;
  if (d.dir === "new") {
    return (
      <span className="wk-kpiDelta">
        <span className="wk-dNew">New</span>
        <span className="wk-dVs">vs prev</span>
      </span>
    );
  }
  return (
    <span
      className={`wk-kpiDelta ${
        d.dir === "up" ? "wk-kpiDelta--up" : d.dir === "down" ? "wk-kpiDelta--down" : ""
      }`}
    >
      {d.dir === "up" && <ArrowUpRight size={13} strokeWidth={2.4} aria-hidden />}
      {d.dir === "down" && <ArrowDownRight size={13} strokeWidth={2.4} aria-hidden />}
      {d.pct === null ? " - " : `${d.pct > 0 ? "+" : ""}${d.pct}%`}
      <span className="wk-dVs">vs prev</span>
    </span>
  );
}

export function InlineEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="wk-state wk-stateInline">
      <BarChart3 size={26} className="wk-stateIcon" aria-hidden />
      <p className="wk-stateTitle">{title}</p>
      <p className="wk-stateText">{body}</p>
    </div>
  );
}
