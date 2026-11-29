"use client";

import { useCallback, useEffect, useState } from "react";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft } from "lucide-react";
import { useContent } from "@/lib/use-content";
import type { LegalHistoryEvent } from "@/lib/legal";
import "@/features/settings/settings.css";

const DECISION_LABELS: Record<string, string> = {
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  PRESENTED: "Presented",
  ACKNOWLEDGED: "Acknowledged",
  NOT_APPLICABLE: "Not applicable",
};

const CONSENT_LABELS: Record<string, string> = {
  GRANTED: "Granted",
  WITHDRAWN: "Withdrawn",
  DENIED: "Denied",
};

export default function HistoryClient() {
  const [history, setHistory] = useState<LegalHistoryEvent[] | null>(null);
  const [error, setError] = useState(false);
  const { entries: t } = useContent({
    "settings.history_topbar": "Decision history",
    "settings.history_empty": "No decisions recorded yet. Acceptances, notice views and consent changes appear here.",
    "settings.history_load_error": "Could not load your decision history. Try again.",
    "ui.back_label": "Back",
  });
  const goBack = useBack("/settings/legal");

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/legal/history?limit=100", { signal });
      if (signal?.aborted) return;
      if (!res.ok) {
        setError(true);
        return;
      }
      const json = await res.json();
      if (signal?.aborted) return;
      setHistory(Array.isArray(json.history) ? json.history : []);
    } catch {
      if (signal?.aborted) return;
      setError(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label={t["ui.back_label"]} onClick={() => goBack()} className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.history_topbar"]}</h1>
        </div>
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        {error ? (
          <p className="st-help" style={{ padding: "12px 16px" }}>
            {t["settings.history_load_error"]}
          </p>
        ) : history === null ? (
          <p className="st-help" style={{ padding: "12px 16px" }}>
            Loading…
          </p>
        ) : history.length === 0 ? (
          <p className="st-help" style={{ padding: "12px 16px" }}>
            {t["settings.history_empty"]}
          </p>
        ) : (
          <div className="st-list">
            {history.map((event) => {
              const label =
                event.type === "consent"
                  ? CONSENT_LABELS[event.status ?? ""] ?? event.status
                  : DECISION_LABELS[event.decision ?? ""] ?? event.decision;
              const subject =
                event.type === "consent" ? event.purpose : event.title ?? event.slug;
              return (
                <div key={event.id} className="st-row st-row--static">
                  <div className="st-consentBody">
                    <p className="st-consentTitle">{subject}</p>
                    <p className="st-consentSub">
                      {label}
                      {event.version ? ` · v${event.version.replace("v", "")}` : ""}
                      {" · "}
                      {fmtDate(event.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
