"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Lock } from "lucide-react";
import type { FullAnalytics } from "@/lib/analytics/payload";
import { AllVideos } from "./AllVideos";
import { colors as C, radius as R } from "@/design-system";

const card: React.CSSProperties = {
  background: C.surface,
  border: `1px solid ${C.line}`,
  borderRadius: R.rlg,
};

type State =
  | { kind: "loading" }
  | { kind: "ready"; data: FullAnalytics }
  | { kind: "error"; message: string; locked: boolean };

export function VideosTab() {
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/creator/analytics?range=d30", { cache: "no-store" });
      if (res.status === 403) {
        const body = await res.json().catch(() => null);
        setState({ kind: "error", message: body?.error ?? "Analytics requires a paid plan", locked: true });
        return;
      }
      if (!res.ok) {
        setState({ kind: "error", message: "Could not load your videos right now.", locked: false });
        return;
      }
      const json = await res.json();
      setState({ kind: "ready", data: json as FullAnalytics });
    } catch {
      setState({ kind: "error", message: "Network error. Please try again.", locked: false });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.kind === "loading") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ ...card, height: 64, opacity: 0.4 + i * 0.15 }} />
        ))}
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div style={{ ...card, padding: 36, textAlign: "center" }} role="status">
        {state.locked ? <Lock size={30} strokeWidth={1.75} aria-hidden /> : <RefreshCw size={30} strokeWidth={1.75} aria-hidden />}
        <p style={{ margin: "12px 0 4px", fontSize: 17, fontWeight: 700, color: C.ink }}>
          {state.locked ? "Analytics are a paid-plan feature" : "Could not load videos"}
        </p>
        <p style={{ margin: 0, fontSize: 13.5, color: C.ink3 }}>{state.message}</p>
        {state.locked ? (
          <Link
            href="/settings/billing"
            style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 16, minHeight: 42, padding: "0 20px", borderRadius: R.rmd, background: C.accentCta, color: C.accentInk, fontWeight: 650, fontSize: 14, textDecoration: "none" }}
          >
            See Creator Silver
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => void load()}
            style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 16, minHeight: 42, padding: "0 20px", borderRadius: R.rmd, border: `1px solid ${C.lineStrong}`, background: "transparent", color: C.ink, fontWeight: 650, fontSize: 14, cursor: "pointer" }}
          >
            <RefreshCw size={15} strokeWidth={2} />
            Retry
          </button>
        )}
      </div>
    );
  }

  return <AllVideos data={state.data} />;
}
