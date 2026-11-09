"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, ShieldOff, Copy, Check } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass } from "@/components/admin/form";
import { cn } from "@/utils/cn";
import { beginMfaSetup, confirmMfaSetup, disableMfa, generateMfaRecoveryCodes } from "@/lib/supabase/actions";

type SecurityEvent = {
  id: string;
  time: string;
  event_type:
    | "rate_limit_blocked"
    | "gate_failed"
    | "admin_login_failed"
    | "admin_login"
    | "new_device_login"
    | "password_changed"
    | "email_changed"
    | "identity_linked"
    | "identity_unlinked"
    | "mfa_enabled"
    | "mfa_disabled"
    | "mfa_verify_failed"
    | "webhook_signature_invalid"
    | "payment_mismatch"
    | "plan_transition_rejected"
    | "subscription_activated"
    | "subscription_denied"
    | "subscription_reconciled";
  scope: string;
  key: string;
  count: number;
  detail: Record<string, unknown>;
};

type Stats = {
  blocked24h: number;
  gateFailed24h: number;
  loginFailed24h: number;
  mfaFailed24h: number;
  logins24h: number;
};

const eventFilters = [
  "all",
  "rate_limit_blocked",
  "gate_failed",
  "admin_login_failed",
  "mfa_verify_failed",
  "admin_login",
  "new_device_login",
  "password_changed",
  "email_changed",
  "identity_linked",
  "identity_unlinked",
  "mfa_enabled",
  "mfa_disabled",
  "webhook_signature_invalid",
  "payment_mismatch",
  "plan_transition_rejected",
  "subscription_activated",
  "subscription_denied",
  "subscription_reconciled",
] as const;

const eventLabels: Record<SecurityEvent["event_type"], string> = {
  rate_limit_blocked: "Rate limit blocked",
  gate_failed: "Gate blocked",
  admin_login_failed: "Login failed",
  admin_login: "Login success",
  new_device_login: "New device login",
  password_changed: "Password changed",
  email_changed: "Email changed",
  identity_linked: "Account linked",
  identity_unlinked: "Account unlinked",
  mfa_enabled: "MFA enabled",
  mfa_disabled: "MFA disabled",
  mfa_verify_failed: "MFA verify failed",
  webhook_signature_invalid: "Webhook signature invalid",
  payment_mismatch: "Payment mismatch",
  plan_transition_rejected: "Plan transition rejected",
  subscription_activated: "Subscription activated",
  subscription_denied: "Subscription denied",
  subscription_reconciled: "Subscription reconciled",
};

function eventColor(type: SecurityEvent["event_type"]): string {
  if (type === "admin_login" || type === "subscription_activated") return "text-success";
  if (
    type === "new_device_login" ||
    type === "mfa_enabled" ||
    type === "mfa_disabled" ||
    type === "password_changed" ||
    type === "email_changed" ||
    type === "identity_linked" ||
    type === "identity_unlinked" ||
    type === "subscription_reconciled"
  )
    return "text-warning";
  return "text-error";
}

function summarize(detail: Record<string, unknown>): string {
  const keys = Object.keys(detail ?? {});
  if (keys.length === 0) return " - ";
  const json = JSON.stringify(detail);
  return json.length > 140 ? `${json.slice(0, 137)}…` : json;
}

export default function SecurityPage() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [stats, setStats] = useState<Stats>({
    blocked24h: 0,
    gateFailed24h: 0,
    loginFailed24h: 0,
    mfaFailed24h: 0,
    logins24h: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<(typeof eventFilters)[number]>("all");

  const load = useCallback(() => {
    fetch("/api/security-events")
      .then((res) => {
        setLoading(true);
        return res.json();
      })
      .then((data) => {
        if (data?.error) {
          setError(data.error);
          return;
        }
        setEvents(data.entries ?? []);
        setStats(data.stats ?? { blocked24h: 0, gateFailed24h: 0, loginFailed24h: 0, mfaFailed24h: 0, logins24h: 0 });
      })
      .catch((err) => {
        console.error(err);
        setError("Failed to load security events");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(
    () => (filter === "all" ? events : events.filter((e) => e.event_type === filter)),
    [events, filter]
  );

  const columns: Column<SecurityEvent>[] = [
    {
      key: "time",
      header: "Timestamp",
      width: 170,
      render: (e) => (
        <span className="whitespace-nowrap text-ink-3">
          {new Date(e.time).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
      ),
    },
    {
      key: "event_type",
      header: "Event",
      width: 170,
      render: (e) => (
        <span className={cn("font-medium", eventColor(e.event_type))}>{eventLabels[e.event_type]}</span>
      ),
    },
    {
      key: "scope",
      header: "App",
      width: 90,
      render: (e) => <span className="text-ink-2">{e.scope}</span>,
    },
    {
      key: "key",
      header: "IP / Account",
      width: 160,
      render: (e) => <span className="font-mono text-micro text-ink-2">{e.key}</span>,
    },
    {
      key: "count",
      header: "Count",
      width: 80,
      render: (e) => (e.count > 1 ? <span className="font-mono text-micro text-ink">×{e.count}</span> : <span className="text-ink-3">1</span>),
    },
    {
      key: "detail",
      header: "Details",
      render: (e) => (
        <code className="block truncate font-mono text-micro text-ink-3" title={summarize(e.detail)}>
          {summarize(e.detail)}
        </code>
      ),
    },
  ];

  const statCards = [
    { label: "Rate limit block events (24h)", value: stats.blocked24h, danger: true },
    { label: "Gate block events (24h)", value: stats.gateFailed24h, danger: true },
    { label: "Failed login events (24h)", value: stats.loginFailed24h, danger: true },
    { label: "Failed MFA attempts (24h)", value: stats.mfaFailed24h, danger: true },
    { label: "Successful logins (24h)", value: stats.logins24h, danger: false },
  ];

  return (
    <>
      <PageHeader title="Security" description="Attack attempts, rate-limit blocks, and admin login activity" />

      <MfaSection />

      <div className="grid grid-cols-2 gap-3 pb-5 lg:grid-cols-5">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-rmd border border-line bg-surface p-4">
            <p className={cn("text-body font-semibold", card.danger && card.value > 0 ? "text-error" : "text-ink")}>{card.value.toLocaleString("en-IN")}</p>
            <p className="pt-1 text-micro text-ink-3">{card.label}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5 pb-4">
        {eventFilters.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
              filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {f === "all" ? "All" : eventLabels[f]}
          </button>
        ))}
      </div>

      {error ? (
        <p className="py-12 text-center text-micro text-error">{error}</p>
      ) : loading ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading security events…</p>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(e) => e.id}
            virtual
            empty={
              filter === "all"
                ? "No security events in the last 24 hours"
                : `No ${eventLabels[filter]} events in the last 24 hours`
            }
          />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {events.length} events (last 24h)</p>
        </>
      )}
    </>
  );
}

function MfaSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null);
  const [setupError, setSetupError] = useState("");
  const [confirmState, setConfirmState] = useState<{ error?: string; success?: boolean } | undefined>(undefined);
  const [copying, setCopying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [codesError, setCodesError] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [disableError, setDisableError] = useState("");
  const [codesCode, setCodesCode] = useState("");
  const [pendingDisable, setPendingDisable] = useState(false);
  const [pendingCodes, setPendingCodes] = useState(false);

  useEffect(() => {
    beginMfaSetup().then((res) => {
      if ("error" in res) {
        setSetupError(res.error);
        return;
      }
      setSecret(res.secret ?? null);
      setOtpauthUrl(res.otpauthUrl ?? null);
      setEnabled(res.enabled);
    });
  }, []);

  async function onConfirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setConfirming(true);
    const res = await confirmMfaSetup(undefined, fd);
    setConfirming(false);
    setConfirmState(res);
    if (res.success) setEnabled(true);
  }

  async function onDisable() {
    const code = disableCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setDisableError("Enter your 6-digit authenticator code.");
      return;
    }
    setDisabling(true);
    setDisableError("");
    const res = await disableMfa(code);
    setDisabling(false);
    if (res.error) {
      setDisableError(res.error);
      return;
    }
    setPendingDisable(false);
    setDisableCode("");
    setEnabled(false);
    setSecret(null);
    setOtpauthUrl(null);
  }

  async function onCopySecret() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopying(true);
      setTimeout(() => setCopying(false), 1500);
    } catch {
      // clipboard unavailable  -  manual copy still possible
    }
  }

  async function onGenerateCodes() {
    const code = codesCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setCodesError("Enter your 6-digit authenticator code.");
      return;
    }
    setGeneratingCodes(true);
    setCodesError("");
    const res = await generateMfaRecoveryCodes(code);
    setGeneratingCodes(false);
    if ("error" in res) {
      setCodesError(res.error);
      return;
    }
    setPendingCodes(false);
    setCodesCode("");
    setRecoveryCodes(res.codes);
  }

  async function onCopyCodes() {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopying(true);
      setTimeout(() => setCopying(false), 1500);
    } catch {
      // clipboard unavailable  -  manual copy still possible
    }
  }

  return (
    <div className="mb-5 rounded-rmd border border-line bg-surface p-5">
      <div className="flex items-center gap-2.5">
        {enabled ? (
          <ShieldCheck size={18} className="text-success" />
        ) : (
          <ShieldOff size={18} className="text-ink-3" />
        )}
        <h2 className="text-label font-semibold text-ink">Two-factor authentication</h2>
      </div>

      {setupError && <p className="pt-3 text-micro font-medium text-error">{setupError}</p>}

      {enabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <p className="text-micro text-ink-3">
            Your admin login requires a 6-digit authenticator code.
          </p>
          <Button variant="secondary" size="sm" onClick={() => { setDisableError(""); setPendingDisable(true); }} disabled={disabling}>
            {disabling ? "Disabling…" : "Disable MFA"}
          </Button>
        </div>
      ) : enabled === false ? (
        <div className="pt-4">
          <p className="pb-3 text-micro text-ink-3">
            Add a TOTP secret to your authenticator app (Google Authenticator, 1Password, Authy…), then confirm with a
            code to enable.
          </p>
          <form onSubmit={onConfirm} className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-end">
            <div className="w-full sm:max-w-52">
              <Field label="Authenticator code">
                <input
                  type="text"
                  name="code"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="000000"
                  className={inputClass}
                  required
                />
              </Field>
            </div>
            <Button type="submit" size="sm" disabled={confirming}>
              {confirming ? "Enabling…" : "Enable MFA"}
            </Button>
          </form>
          {confirmState?.error && <p className="pt-2 text-micro font-medium text-error">{confirmState.error}</p>}
          {confirmState?.success && <p className="pt-2 text-micro font-medium text-success">Two-factor authentication is now on.</p>}
        </div>
      ) : (
        <p className="pt-4 text-micro text-ink-3">Checking your setup…</p>
      )}

      {secret && (
        <div className="pt-4">
          <p className="pb-2 text-micro text-ink-3">
            {enabled ? "Your current secret (keep it backed up):" : "Scan or add this secret to your app:"}
          </p>
          <div className="flex flex-wrap items-center gap-3 rounded-rsm border border-line bg-bg p-3">
            <code className="break-all font-mono text-micro text-ink">{secret}</code>
            <Button variant="ghost" size="sm" onClick={onCopySecret}>
              {copying ? <Check size={14} className="text-success" /> : <Copy size={14} />}
              {copying ? "Copied" : "Copy secret"}
            </Button>
          </div>
          {otpauthUrl && (
            <p className="pt-2 text-micro text-ink-3">
              Manual entry: <code className="break-all font-mono text-ink-2">{otpauthUrl}</code>
            </p>
          )}
        </div>
      )}

      {enabled && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="pb-2 text-label font-semibold text-ink">Recovery codes</p>
          <p className="pb-3 text-micro text-ink-3">
            Use a recovery code to sign in if you lose your authenticator. Each code is single-use. We show them to you
            once  -  copy them somewhere safe (password manager, locked note).
          </p>
          {!recoveryCodes ? (
            <Button variant="secondary" size="sm" onClick={() => { setCodesError(""); setPendingCodes(true); }} disabled={generatingCodes}>
              {generatingCodes ? "Generating…" : "Generate recovery codes"}
            </Button>
          ) : (
            <div className="rounded-rsm border border-line bg-bg p-3">
              <p className="pb-2 text-micro text-warning">
                Save these now  -  we will not show them again. The old set is now invalid.
              </p>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-micro text-ink sm:grid-cols-4">
                {recoveryCodes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="pt-3">
                <Button variant="ghost" size="sm" onClick={onCopyCodes}>
                  {copying ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                  {copying ? "Copied" : "Copy all"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <Sheet open={pendingDisable} onOpenChange={(open) => { if (!open) setPendingDisable(false); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Disable two-factor authentication?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            This account will no longer require an authenticator code at login.
          </p>
          <div style={{ marginTop: 14 }}>
            <Field label="Authenticator code">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                className={inputClass}
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
              />
            </Field>
          </div>
          {disableError && <p role="alert" className="pt-2 text-micro font-medium text-error">{disableError}</p>}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingDisable(false)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              className="bg-like text-white hover:brightness-110"
              disabled={disabling}
              onClick={onDisable}
            >
              {disabling ? "Disabling…" : "Confirm"}
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={pendingCodes} onOpenChange={(open) => { if (!open) setPendingCodes(false); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Generate new recovery codes?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            Any previously generated codes stop working immediately.
          </p>
          <div style={{ marginTop: 14 }}>
            <Field label="Authenticator code">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                className={inputClass}
                value={codesCode}
                onChange={(e) => setCodesCode(e.target.value)}
              />
            </Field>
          </div>
          {codesError && <p role="alert" className="pt-2 text-micro font-medium text-error">{codesError}</p>}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingCodes(false)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              disabled={generatingCodes}
              onClick={onGenerateCodes}
            >
              {generatingCodes ? "Generating…" : "Confirm"}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
