"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import type { FullAnalytics } from "@/lib/analytics/payload";
import { parseAnalyticsEnvelope } from "@/lib/analytics/envelope";
import { AllVideos } from "./AllVideos";
import { colors as C, radius as R } from "@/design-system";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";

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
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async (signal?: AbortSignal) => {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/creator/analytics?range=d30", { cache: "no-store", signal });
      if (signal?.aborted) return;
      if (res.status === 403) {
        const body = await res.json().catch(() => null);
        if (signal?.aborted) return;
        setState({ kind: "error", message: body?.error ?? "Analytics requires a paid plan", locked: true });
        return;
      }
      if (!res.ok) {
        setState({ kind: "error", message: "Could not load your videos right now.", locked: false });
        return;
      }
      const json = await res.json().catch(() => null);
      if (signal?.aborted) return;
      const payload = parseAnalyticsEnvelope(json);
      if (!payload) {
        setState({ kind: "error", message: "Could not read your video analytics.", locked: false });
        return;
      }
      setState({ kind: "ready", data: payload });
    } catch {
      if (signal?.aborted) return;
      setState({ kind: "error", message: "Network error. Please try again.", locked: false });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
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
      <div style={card}>
        {state.locked ? (
          <EmptyState
            compact
            icon={Lock}
            title="Analytics are a paid-plan feature"
            description={state.message}
            actionLabel="See Creator Silver"
            onAction={() => router.push("/settings/billing")}
          />
        ) : (
          <ErrorState
            compact
            title="Could not load videos"
            description={state.message}
            onRetry={() => void load()}
          />
        )}
      </div>
    );
  }

  return <AllVideos data={state.data} />;
}
