"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlanOffer } from "@/lib/plan-presentation";
import { TIER_FOR } from "@/lib/plan-presentation";
import { EliteSwitchDialog } from "./EliteSwitchDialog";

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

  const load = useCallback(async () => {
    try {
      const res = await api("/api/creator/elite");
      if (res.status === 401) {
        setGrant(null);
        return;
      }
      const body = res.json as { grant?: Grant | null } | null;
      setGrant(body?.grant ?? null);
      setError(null);
    } catch {
      // A failed read must not blank the strip  -  it just leaves the invite CTA.
      setGrant(null);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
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
      ? `Granted for ${grant.durationDays} days  -  active until ${new Date(grant.validUntil).toLocaleDateString("en-IN")}.`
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
    <section className="st-priceCurrent" aria-label="Elite plan" aria-live="polite">
      <div className="st-priceCurrentTop">
        <div>
          <h3 className="st-priceCurrentName" style={{ fontSize: 18 }}>
            {name}
          </h3>
          <p className="st-priceCurrentMeta">
            {state === "REQUESTED" && "Request received  -  our team is reviewing it."}
            {state === "OFFERED" && `Elite is ready for you. ${summary}`}
            {state === "ACTIVE" && `You're on Elite. ${summary}`}
            {(state === "REJECTED" || state === "DECLINED" || state === "EXPIRED" || state === "REVOKED") &&
              `Previous ${state === "REJECTED" ? "request was not approved" : "grant ended"}${
                grant?.feedback ? `  -  ${grant.feedback}` : ""
              }. You can request again.`}
            {state === "none" && `${summary}. By invitation  -  request it and our team reviews it.`}
          </p>
        </div>

        <div className="st-eliteAction">
          {state === "REQUESTED" && (
            <span className="st-elitePending" role="status">
              Under review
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
                {busy === "accept" ? "Switching…" : "Accept"}
              </button>
              <button
                type="button"
                className="st-btn st-btn--ghost st-btn--sm"
                onClick={() => void run("decline", { id: grant?.id })}
                disabled={busy !== null}
              >
                {busy === "decline" ? "Declining…" : "Not now"}
              </button>
            </>
          )}

          {state === "ACTIVE" && (
            <span className="st-eliteActive" role="status">
              Active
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
                ? "Sending…"
                : state === "none"
                  ? "Request an invite"
                  : "Request again"}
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
