"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { cn } from "@/utils/cn";
import { UPLOAD_BLOCK_MESSAGES, parseAllowance, type UploadAllowance } from "@/lib/upload-policy";

type TrustAction = "grant" | "revoke" | "lift-hold" | "extend-hold";

type Strike = {
  actionKey: string;
  reason: string | null;
  createdAt: string;
  live: boolean;
};

type Hold = {
  startsAt: string;
  endsAt: string;
  source: "ADMIN" | "STRIKE_THRESHOLD";
  reason: string;
};

type TrustUser = {
  id: string;
  name: string | null;
  username: string | null;
  role: string;
  plan: string;
  accountStatus: string | null;
  autoPublishOverride: "GRANT" | "REVOKE" | null;
};

type TrustData = {
  user: TrustUser | null;
  eligible: boolean;
  approvalsSinceStrike: number;
  approvalsNeeded: number;
  liveStrikes: number;
  strikes: Strike[];
  hold: Hold | null;
  allowance: UploadAllowance | null;
  fingerprintCoverage: { removed: number; withAssetFingerprint: number };
  recentVerdicts: unknown[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="pt-4">
      <h3 className="text-micro font-semibold uppercase tracking-wide text-ink-3">{title}</h3>
      <div className="pt-2 text-label text-ink-2">{children}</div>
    </section>
  );
}

export function CreatorTrustDrawer({
  creatorId,
  onClose,
}: {
  creatorId: string | null;
  onClose: () => void;
}) {
  return (
    <CreatorTrustDrawerContent
      key={creatorId ?? "closed"}
      creatorId={creatorId}
      onClose={onClose}
    />
  );
}

function CreatorTrustDrawerContent({
  creatorId,
  onClose,
}: {
  creatorId: string | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<TrustData | null>(null);
  const [loading, setLoading] = useState(creatorId !== null);
  const [loadError, setLoadError] = useState("");
  const [action, setAction] = useState<TrustAction | null>(null);
  const [reason, setReason] = useState("");
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const fetchTrust = useCallback(async (): Promise<
    { data: TrustData } | { error: string } | null
  > => {
    if (!creatorId) return null;
    try {
      const res = await fetch(`/api/users/${creatorId}/moderation`, { cache: "no-store" });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const body = (await res.json()) as { ok?: boolean; data?: unknown };
      const payload = isRecord(body.data) ? body.data : null;
      if (!payload || payload.user === null || payload.user === undefined) {
        return { error: "User not found." };
      }
      const user = payload.user as TrustUser;
      const coverage = isRecord(payload.fingerprintCoverage) ? payload.fingerprintCoverage : {};
      return {
        data: {
          user,
          eligible: payload.eligible === true,
          approvalsSinceStrike:
            typeof payload.approvalsSinceStrike === "number" ? payload.approvalsSinceStrike : 0,
          approvalsNeeded:
            typeof payload.approvalsNeeded === "number" ? payload.approvalsNeeded : 10,
          liveStrikes: typeof payload.liveStrikes === "number" ? payload.liveStrikes : 0,
          strikes: Array.isArray(payload.strikes) ? (payload.strikes as Strike[]) : [],
          hold: isRecord(payload.hold) ? (payload.hold as Hold) : null,
          allowance: parseAllowance(payload.allowance),
          fingerprintCoverage: {
            removed: typeof coverage.removed === "number" ? coverage.removed : 0,
            withAssetFingerprint:
              typeof coverage.withAssetFingerprint === "number" ? coverage.withAssetFingerprint : 0,
          },
          recentVerdicts: Array.isArray(payload.recentVerdicts) ? payload.recentVerdicts : [],
        },
      };
    } catch {
      return { error: "Couldn't load creator trust." };
    }
  }, [creatorId]);

  const applyResult = useCallback(
    (result: { data: TrustData } | { error: string } | null) => {
      if (!result) return;
      if ("error" in result) {
        setData(null);
        setLoadError(result.error);
        return;
      }
      setData(result.data);
      setLoadError("");
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    void fetchTrust().then((result) => {
      if (cancelled) return;
      applyResult(result);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchTrust, applyResult]);

  const openAction = (next: TrustAction) => {
    setAction(next);
    setReason("");
    setDays(30);
    setActionError("");
  };

  const submitAction = async () => {
    if (!creatorId || !action) return;
    if (!reason.trim()) {
      setActionError("A reason is required.");
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      const res = await fetch(`/api/users/${creatorId}/moderation`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reason,
          ...(action === "extend-hold" ? { days } : {}),
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: { message?: string } }
        | null;
      if (!res.ok || body?.ok !== true) {
        setActionError(body?.error?.message ?? "Action failed.");
        return;
      }
      setAction(null);
      setReason("");
      setLoading(true);
      applyResult(await fetchTrust());
    } catch {
      setActionError("Action failed.");
    } finally {
      setBusy(false);
      setLoading(false);
    }
  };

  const allowance = data?.allowance ?? null;

  return (
    <Sheet open={creatorId !== null} onOpenChange={(open) => { if (!open) onClose(); }} title="Creator trust">
      <div style={{ padding: 20 }}>
        {loading ? (
          <SkeletonRows label="Loading creator trust…" compact />
        ) : loadError ? (
          <p role="alert" className="rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
            {loadError}
          </p>
        ) : data?.user ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {data.user.name || data.user.username || "Creator"}
              </h2>
              {data.user.username ? <span className="text-micro text-ink-3">@{data.user.username}</span> : null}
              <StatusBadge status={data.user.role} />
              <StatusBadge status={data.user.plan} />
              {data.user.accountStatus && data.user.accountStatus !== "ACTIVE" ? (
                <StatusBadge status={data.user.accountStatus} />
              ) : null}
              {data.user.autoPublishOverride ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-micro font-medium",
                    data.user.autoPublishOverride === "GRANT"
                      ? "bg-success/10 text-success"
                      : "bg-like/10 text-error"
                  )}
                >
                  Auto-publish {data.user.autoPublishOverride.toLowerCase()}
                </span>
              ) : null}
            </div>

            <Section title="Eligibility">
              <p>
                {data.eligible
                  ? "Eligible for auto-publish."
                  : `${data.approvalsSinceStrike} of ${data.approvalsNeeded} consecutive approvals since the last strike.`}
              </p>
              <p className="pt-1 text-micro text-ink-3">
                Only human verdicts count; approvals reset on a strike.
              </p>
            </Section>

            <Section title="Allowance">
              {allowance === null ? (
                <p className="text-micro text-ink-3">Allowance unavailable.</p>
              ) : (
                <>
                  <p>
                    {allowance.monthly.used} of {allowance.monthly.limit} this month ·{" "}
                    {allowance.daily.used} of {allowance.daily.limit} today
                  </p>
                  {allowance.reason ? (
                    <p className="pt-1 text-error">{UPLOAD_BLOCK_MESSAGES[allowance.reason](allowance)}</p>
                  ) : null}
                </>
              )}
            </Section>

            <Section title="Strikes">
              <p>
                {data.liveStrikes} live strike{data.liveStrikes === 1 ? "" : "s"}
              </p>
              {data.strikes.length > 0 ? (
                <ul className="flex flex-col gap-1 pt-2">
                  {data.strikes.map((strike) => (
                    <li key={strike.actionKey} className="flex flex-wrap items-baseline gap-2">
                      <span className="text-micro text-ink-3">{formatDate(strike.createdAt)}</span>
                      <span className="min-w-0 flex-1 truncate">{strike.reason ?? strike.actionKey}</span>
                      {strike.live ? <span className="text-micro text-warning">live</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pt-1 text-micro text-ink-3">No strikes.</p>
              )}
            </Section>

            <Section title="Fingerprint capture">
              <p>
                {data.fingerprintCoverage.withAssetFingerprint} of {data.fingerprintCoverage.removed} removed
                videos fingerprinted
              </p>
              {data.fingerprintCoverage.removed > 0 &&
              data.fingerprintCoverage.withAssetFingerprint === 0 ? (
                <p className="pt-1 text-micro text-error">
                  Capture is failing — check the Stream CDN referer rules.
                </p>
              ) : null}
            </Section>

            <Section title="Hold">
              {data.hold ? (
                <>
                  <p>
                    {data.hold.source === "ADMIN" ? "Set by an admin" : "Automatic, three live strikes"} ·
                    until {formatDate(data.hold.endsAt)}
                  </p>
                  <p className="pt-1 text-micro text-ink-3">{data.hold.reason}</p>
                </>
              ) : (
                <p className="text-micro text-ink-3">No live hold.</p>
              )}
            </Section>

            <Section title="Actions">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => openAction("grant")}>
                  Grant auto-publish
                </Button>
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => openAction("revoke")}>
                  Revoke auto-publish
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy || !data.hold}
                  onClick={() => openAction("lift-hold")}
                >
                  Lift hold
                </Button>
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => openAction("extend-hold")}>
                  Extend hold
                </Button>
              </div>
              {actionError && !action ? (
                <p role="alert" className="pt-2 text-micro text-error">
                  {actionError}
                </p>
              ) : null}
            </Section>
          </>
        ) : null}
      </div>

      <Sheet open={action !== null} onOpenChange={(open) => { if (!open && !busy) setAction(null); }} title="Confirm action">
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            {action === "grant"
              ? "Grant auto-publish?"
              : action === "revoke"
                ? "Revoke auto-publish?"
                : action === "lift-hold"
                  ? "Lift this hold?"
                  : "Extend this hold?"}
          </h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            Recorded in the audit log and visible to the creator.
          </p>
          {action === "extend-hold" ? (
            <label className="flex items-center gap-2 pt-3 text-micro text-ink-2">
              Days
              <input
                type="number"
                min={1}
                max={3660}
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="h-8 w-24 rounded-rsm border border-line bg-surface px-2 text-micro text-ink focus:border-accent focus:outline-none"
              />
            </label>
          ) : null}
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (required, recorded in the audit log)"
            rows={3}
            style={{ width: "100%", marginTop: 12, padding: 8, borderRadius: 8, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "inherit", fontSize: 13 }}
          />
          {actionError ? (
            <p role="alert" className="pt-2 text-micro text-error">
              {actionError}
            </p>
          ) : null}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth disabled={busy} onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button variant="primary" fullWidth disabled={busy} onClick={() => void submitAction()}>
              {busy ? "Working…" : "Confirm"}
            </Button>
          </div>
        </div>
      </Sheet>
    </Sheet>
  );
}
