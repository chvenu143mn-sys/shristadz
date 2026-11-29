"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlanOffer } from "@/lib/plan-presentation";
import { TIER_FOR } from "@/lib/plan-presentation";
import { EliteSwitchDialog } from "./EliteSwitchDialog";
import { useContent } from "@/lib/use-content";

interface EliteStripProps {
  plans: PlanOffer[];
  currentPlanName?: string;
  onSwitched?: () => void;
}

type GrantState =
  | "none"
  | "REQUESTED"
  | "OFFERED"
  | "ACTIVE"
  | "REJECTED"
  | "DECLINED"
  | "EXPIRED"
  | "REVOKED";

interface Grant {
  id: string;
  state: Exclude<GrantState, "none">;
  createdAt?: string;
  grantedAt?: string | null;
  durationDays?: number | null;
  validUntil?: string | null;
  priorPlan?: string | null;
  feedback?: string | null;
}

const RETRYABLE: GrantState[] = ["none", "REJECTED", "DECLINED", "EXPIRED", "REVOKED"];

async function api(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; json: unknown }> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...(init?.headers ?? {}) } : init?.headers,
  });
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, json };
}

/**
 * The route answers `{ error: { code, message } }`; read that shape rather than
 * a bare `{ message }` so a server-side reason ("only approved creators may
 * request Elite") reaches the creator instead of a canned fallback.
 */
function messageOf(json: unknown, fallback: string): string {
  if (json && typeof json === "object") {
    const err = (json as { error?: { code?: string; message?: string } }).error;
    if (err && typeof err.message === "string" && err.message) return err.message;
  }
  return fallback;
}

export function EliteStrip({ plans, currentPlanName, onSwitched }: EliteStripProps) {
  const elitePlan = plans.find((p) => p.id === "ELITE");
  const [grant, setGrant] = useState<Grant | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<"request" | "accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { entries: t } = useContent({
    "billing.elite_requested": "Request received - our team is reviewing it.",
    "billing.elite_offered": "Elite is ready for you. {summary}",
    "billing.elite_active": "You're on Elite. {summary}",
    "billing.elite_prev_rejected": "Previous request was not approved",
    "billing.elite_prev_ended": "Previous grant ended",
    "billing.elite_prev_tail": "{reason}{feedback}. You can request again.",
    "billing.elite_none": "{summary}. By invitation - request it and our team reviews it.",
    "billing.elite_granted": "Granted for {days} days - active until {date}.",
    "billing.elite_under_review": "Under review",
    "billing.elite_switching": "Switching…",
    "billing.elite_accept": "Accept",
    "billing.elite_declining": "Declining…",
    "billing.elite_not_now": "Not now",
    "billing.elite_active_tag": "Active",
    "billing.elite_sending": "Sending…",
    "billing.elite_request_invite": "Request an invite",
    "billing.elite_request_again": "Request again",
    "billing.elite_aria": "Elite plan",
  });

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await api("/api/creator/elite", { cache: "no-store", signal });
      if (signal?.aborted) return;
      if (res.status === 401) {
        setGrant(null);
        return;
      }
      const body = res.json as { grant?: Grant | null } | null;
      setGrant(body?.grant ?? null);
      setError(null);
    } catch {
      if (signal?.aborted) return;
      // A failed read must not blank the strip  -  it just leaves the invite CTA.
      setGrant(null);
    } finally {
      if (!signal?.aborted) setLoaded(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const run = useCallback(
    async (action: "request" | "accept" | "decline", payload?: Record<string, unknown>) => {
      setBusy(action);
      setError(null);
      try {
        const res = await api("/api/creator/elite", {
          method: "POST",
          body: JSON.stringify({ action, ...payload }),
        });
        if (!res.ok) {
          setError(messageOf(res.json, "Something went wrong. Please try again."));
          return;
        }
        await load();
        if (action === "accept") onSwitched?.();
      } catch {
        setError("Something went wrong. Please try again.");
      } finally {
        setBusy(null);
        setConfirmOpen(false);
      }
    },
    [load, onSwitched]
  );

  if (!elitePlan) return null;

  const name = elitePlan.nameOverride ?? elitePlan.name;
  const state: GrantState = loaded ? (grant?.state ?? "none") : "none";
  const canRequest = RETRYABLE.includes(state);

  const summary =
    grant?.durationDays && grant.validUntil
      ? t["billing.elite_granted"]
          .replace("{days}", String(grant.durationDays))
          .replace("{date}", new Date(grant.validUntil).toLocaleDateString("en-IN"))
      : (elitePlan.summary ?? TIER_FOR.ELITE).split(".")[0];

  const handleAccept = () => {
    const paid = grant?.priorPlan === "PRO" || grant?.priorPlan === "GOLD";
    if (paid) {
      setConfirmOpen(true);
      return;
    }
    void run("accept", { id: grant?.id });
  };

  return (
    <section className="st-priceCurrent" aria-label={t["billing.elite_aria"]} aria-live="polite">
      <div className="st-priceCurrentTop">
        <div>
          <h3 className="st-priceCurrentName" style={{ fontSize: 18 }}>
            {name}
          </h3>
          <p className="st-priceCurrentMeta">
            {state === "REQUESTED" && t["billing.elite_requested"]}
            {state === "OFFERED" && t["billing.elite_offered"].replace("{summary}", summary)}
            {state === "ACTIVE" && t["billing.elite_active"].replace("{summary}", summary)}
            {(state === "REJECTED" || state === "DECLINED" || state === "EXPIRED" || state === "REVOKED") &&
              t["billing.elite_prev_tail"]
                .replace(
                  "{reason}",
                  state === "REJECTED"
                    ? t["billing.elite_prev_rejected"]
                    : t["billing.elite_prev_ended"]
                )
                .replace("{feedback}", grant?.feedback ? `  -  ${grant.feedback}` : "")}
            {state === "none" && t["billing.elite_none"].replace("{summary}", summary)}
          </p>
        </div>

        <div className="st-eliteAction">
          {state === "REQUESTED" && (
            <span className="st-elitePending" role="status">
              {t["billing.elite_under_review"]}
            </span>
          )}

          {state === "OFFERED" && (
            <>
              <button
                type="button"
                className="st-btn st-btn--primary st-btn--sm"
                style={{ flexShrink: 0 }}
                onClick={handleAccept}
                disabled={busy !== null}
              >
                {busy === "accept" ? t["billing.elite_switching"] : t["billing.elite_accept"]}
              </button>
              <button
                type="button"
                className="st-btn st-btn--ghost st-btn--sm"
                onClick={() => void run("decline", { id: grant?.id })}
                disabled={busy !== null}
              >
                {busy === "decline" ? t["billing.elite_declining"] : t["billing.elite_not_now"]}
              </button>
            </>
          )}

          {state === "ACTIVE" && (
            <span className="st-eliteActive" role="status">
              {t["billing.elite_active_tag"]}
            </span>
          )}

          {canRequest && (
            <button
              type="button"
              className="st-btn st-btn--primary st-btn--sm"
              style={{ flexShrink: 0 }}
              onClick={() => void run("request")}
              disabled={busy !== null}
            >
              {busy === "request"
                ? t["billing.elite_sending"]
                : state === "none"
                  ? t["billing.elite_request_invite"]
                  : t["billing.elite_request_again"]}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="st-eliteError" role="alert">
          {error}
        </p>
      )}

      <EliteSwitchDialog
        open={confirmOpen}
        currentPlanName={currentPlanName ?? "your current plan"}
        validUntil={grant?.validUntil ?? null}
        busy={busy === "accept"}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void run("accept", { id: grant?.id })}
      />
    </section>
  );
}
