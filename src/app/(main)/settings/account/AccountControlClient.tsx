"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  Download,
  PauseCircle,
  Trash2,
  AlertTriangle,
  CalendarClock,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";
import {
  requestAccountDeletion,
  cancelAccountDeletion,
  deactivateMyAccount,
  reactivateMyAccount,
} from "@/lib/account-lifecycle";
import { ChangeEmailClient } from "@/features/settings/ChangeEmailClient";
import { LinkedAccountsClient } from "@/features/settings/LinkedAccountsClient";
import { signOut } from "@/lib/supabase/actions";
import { resetAnalytics } from "@/services/analytics";
import "@/features/settings/settings.css";

const LEAVE_REASONS = [
  "Taking a break",
  "Not finding useful content",
  "Too many notifications",
  "Privacy concerns",
  "Technical problems",
  "I don't use Getnayi anymore",
  "Other",
] as const;

type Stage =
  | { s: "home" }
  | { s: "deactivate-info" }
  | { s: "deactivate-confirm" }
  | { s: "delete-info" }
  | { s: "delete-reason" }
  | { s: "delete-reauth" }
  | { s: "delete-final" }
  | { s: "export-reauth" }
  | { s: "pending" };

export default function AccountControlClient({
  status: initialStatus,
  purgeAt: initialPurgeAt,
  currentEmail,
}: {
  status: string;
  purgeAt: string | null;
  currentEmail: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [status, setStatus] = useState(initialStatus);
  const [purgeAt, setPurgeAt] = useState(initialPurgeAt);
  const [stage, setStage] = useState<Stage>(
    initialStatus === "DELETION_PENDING" ? { s: "pending" } : { s: "home" }
  );
  const [reason, setReason] = useState<string>("");
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // GET /api/me/export requires a recent password check (SEC-019)  -  it returns
  // the entire personal dataset in one request.
  async function onExport() {
    setStage({ s: "export-reauth" });
    setPassword("");
    setError("");
  }

  async function onExportConfirm() {
    if (!password) {
      setError("Enter your password to continue.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await fetch("/api/me/verify-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      setBusy(false);
      setError("That password is incorrect.");
      return;
    }

    try {
      const dl = await fetch("/api/me/export", { cache: "no-store" });
      if (!dl.ok) throw new Error();
      const blob = await dl.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "getnayi-data.json";
      a.click();
      URL.revokeObjectURL(url);
      toast("Download started");
    } catch {
      setError("Couldn't export  -  try again");
    } finally {
      setBusy(false);
      setPassword("");
      setStage({ s: "home" });
    }
  }

  async function onDeactivateConfirm() {
    setBusy(true);
    setError("");
    const res = await deactivateMyAccount();
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't deactivate. Try again.");
      return;
    }
    resetAnalytics();
    await signOut();
  }

  async function onReactivate() {
    setBusy(true);
    setError("");
    const res = await reactivateMyAccount();
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't reactivate. Try again.");
      return;
    }
    setStatus("ACTIVE");
    toast("Account reactivated");
    router.refresh();
  }

  async function onRequestDeletion() {
    setBusy(true);
    setError("");
    const res = await requestAccountDeletion(reason || undefined);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't start deletion. Try again.");
      return;
    }
    setStatus("DELETION_PENDING");
    setPurgeAt(res.purgeAt ?? null);
    setStage({ s: "pending" });
  }

  async function onCancelDeletion() {
    setBusy(true);
    setError("");
    const res = await cancelAccountDeletion();
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't cancel. Try again.");
      return;
    }
    setStatus("ACTIVE");
    setPurgeAt(null);
    toast("Deletion cancelled  -  your account is back");
    setStage({ s: "home" });
    router.refresh();
  }

  async function onVerifyPassword() {
    setError("");
    if (!password) {
      setError("Enter your password to continue.");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/me/verify-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body?.error === "Unauthorized" ? "Enter your password to continue." : "That password is incorrect.");
      return;
    }
    setStage({ s: "delete-final" });
  }

  const purgeDate = purgeAt
    ? new Date(purgeAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button
            type="button"
            aria-label="Back"
            onClick={() => (stage.s === "home" ? router.push("/settings") : setStage({ s: "home" }))}
            className="st-backbtn"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Account</h1>
        </div>
      </header>

      <div className="st-page st-page-pad">
        {stage.s === "home" && (
          <div className="flex flex-col gap-4">
            {status === "DEACTIVATED" ? (
              <section className="st-card">
                <p className="st-cardTitle">Account deactivated</p>
                <p className="st-cardBody">
                  Your profile and videos are hidden. Reactivate whenever you&apos;re ready  -  everything is
                  exactly as you left it.
                </p>
                <div className="pt-3">
                  <button type="button" onClick={onReactivate} disabled={busy} className="st-btn">
                    {busy ? "Reactivating…" : "Reactivate account"}
                  </button>
                </div>
              </section>
            ) : (
              <section className="st-card">
                <p className="st-cardTitle">Download your data</p>
                <p className="st-cardBody">
                  Get a copy of everything on your account  -  profile, videos, comments, likes, saves, and
                  activity. One JSON file.
                </p>
                <div className="pt-3">
                  <button type="button" onClick={onExport} className="st-btn">
                    <Download size={16} /> Export my data
                  </button>
                </div>
              </section>
            )}

            {status === "ACTIVE" && (
              <section className="st-card">
                <p className="st-cardTitle">Account ownership &amp; control</p>
                <p className="st-cardBody">
                  Take a break or leave for good. Both are self-service  -  no need to contact support.
                </p>
                <div className="flex flex-col gap-2 pt-3">
                  <button type="button" onClick={() => setStage({ s: "deactivate-info" })} className="st-row st-row--btn">
                    <span className="st-row-left">
                      <span className="st-icon-circle"><PauseCircle size={18} /></span>
                      <span className="st-row-title">Deactivate account</span>
                    </span>
                    <span className="st-row-value">Temporary</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage({ s: "delete-info" })}
                    className="st-row st-row--btn st-row--danger"
                  >
                    <span className="st-row-left">
                      <span className="st-icon-circle"><Trash2 size={18} /></span>
                      <span className="st-row-title">Delete account</span>
                    </span>
                    <span className="st-row-value">Permanent</span>
                  </button>
                </div>
              </section>
            )}

            <ChangeEmailClient currentEmail={currentEmail} />
            <LinkedAccountsClient />

            {error && <p className="st-errorText">{error}</p>}
          </div>
        )}

        {stage.s === "deactivate-info" && (
          <section className="st-card">
            <p className="st-cardTitle">Deactivate your account</p>
            <div className="st-cardBody">
              <p>Deactivating is temporary. Here&apos;s what happens:</p>
              <ul className="st-list">
                <li>Your profile and videos are hidden from other users.</li>
                <li>You can come back anytime  -  sign in and reactivate.</li>
                <li>Nothing is deleted. Your content stays exactly as it is.</li>
                <li>This is <strong>not</strong> permanent deletion.</li>
              </ul>
            </div>
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                Cancel
              </button>
              <button type="button" onClick={() => setStage({ s: "deactivate-confirm" })} className="st-btn">
                Continue
              </button>
            </div>
          </section>
        )}

        {stage.s === "deactivate-confirm" && (
          <section className="st-card">
            <p className="st-cardTitle">Deactivate account?</p>
            <p className="st-cardBody">
              You&apos;ll be signed out now. Your profile stays hidden until you sign back in and reactivate.
            </p>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                Cancel
              </button>
              <button type="button" onClick={onDeactivateConfirm} disabled={busy} className="st-btn">
                {busy ? "Deactivating…" : "Deactivate account"}
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-info" && (
          <section className="st-card">
            <p className="st-cardTitle">Delete your Getnayi account</p>
            <div className="st-cardBody">
              <p>Deleting is permanent after a 30-day grace window. Here&apos;s what happens to:</p>
              <ul className="st-list">
                <li><strong>Profile</strong>  -  permanently removed.</li>
                <li><strong>Videos &amp; posts</strong>  -  deleted, including files on our CDN.</li>
                <li><strong>Followers &amp; following</strong>  -  all connections removed.</li>
                <li><strong>Likes, saves, comments</strong>  -  removed or hidden from others.</li>
                <li><strong>Notifications</strong>  -  cleared.</li>
                <li><strong>Creator / brand info &amp; product associations</strong>  -  removed.</li>
              </ul>
              <p className="pt-2">
                Some records  -  like security logs and legal/financial records where the law requires  -  may be
                kept for a period per our <a href="/privacy" className="st-link">retention policy</a>. They no
                longer identify you personally.
              </p>
            </div>
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                Cancel
              </button>
              <button type="button" onClick={() => setStage({ s: "delete-reason" })} className="st-btn">
                Continue
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-reason" && (
          <section className="st-card">
            <p className="st-cardTitle">Why are you leaving?</p>
            <p className="st-cardBody">Optional  -  it helps us improve. Skipping is fine.</p>
            <div className="flex flex-col gap-1.5 pt-2">
              {LEAVE_REASONS.map((r) => (
                <label key={r} className={`st-choice ${reason === r ? "st-choice--on" : ""}`}>
                  <input
                    type="radio"
                    name="reason"
                    value={r}
                    checked={reason === r}
                    onChange={() => setReason(r)}
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "delete-reauth" })} className="st-btn st-btn--secondary">
                Skip
              </button>
              <button type="button" onClick={() => setStage({ s: "delete-reauth" })} className="st-btn">
                Continue
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-reauth" && (
          <section className="st-card">
            <p className="st-cardTitle">Verify it&apos;s you</p>
            <p className="st-cardBody">
              Because deletion is permanent, confirm your identity first.
            </p>
            <div className="pt-2">
              <label className="st-field">
                <span className="st-label">Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  autoComplete="current-password"
                  name="password"
                  className="st-input"
                  placeholder="Your password"
                  {...MASK_SENSITIVE_FIELDS}
                />
              </label>
            </div>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "delete-info" })} className="st-btn st-btn--secondary">
                Back
              </button>
              <button type="button" onClick={onVerifyPassword} disabled={busy} className="st-btn">
                {busy ? "Verifying…" : "Verify"}
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-final" && (
          <section className="st-card">
            <p className="st-cardTitle">Delete your Getnayi account permanently?</p>
            <p className="st-cardBody">
              This starts permanent deletion. You have <strong>30 days</strong> to change your mind  -  after
              that your account and content cannot be recovered.
            </p>
            <div className="pt-2">
              <label className="st-field">
                <span className="st-label">Type DELETE to confirm</span>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => {
                    setConfirmText(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="DELETE"
                  aria-label="Type DELETE to confirm"
                  className="st-input"
                  autoComplete="off"
                />
              </label>
            </div>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                Keep my account
              </button>
              <button
                type="button"
                onClick={onRequestDeletion}
                disabled={busy || confirmText.trim().toUpperCase() !== "DELETE"}
                className="st-btn st-btn--destructive"
              >
                {busy ? "Starting…" : "Delete account"}
              </button>
            </div>
          </section>
        )}

        {stage.s === "export-reauth" && (
          <section className="st-card">
            <p className="st-cardTitle">Confirm it&apos;s you</p>
            <p className="st-cardBody">
              Your export contains everything on your account, so confirm your password first.
            </p>
            <div className="pt-2">
              <label className="st-field">
                <span className="st-label">Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  autoComplete="current-password"
                  name="export-password"
                  className="st-input"
                  placeholder="Your password"
                  {...MASK_SENSITIVE_FIELDS}
                />
              </label>
            </div>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button
                type="button"
                className="st-btn st-btn--secondary"
                onClick={() => {
                  setStage({ s: "home" });
                  setPassword("");
                  setError("");
                }}
              >
                Cancel
              </button>
              <button type="button" className="st-btn" disabled={busy} onClick={onExportConfirm}>
                {busy ? "Exporting…" : "Export"}
              </button>
            </div>
          </section>
        )}

        {stage.s === "pending" && (
          <section className="st-card">
            <div className="flex items-center gap-2.5 pb-2">
              <CalendarClock size={20} className="text-save" />
              <p className="st-cardTitle">Your account is scheduled for deletion</p>
            </div>
            <p className="st-cardBody">
              Permanent deletion date: <strong>{purgeDate ?? "soon"}</strong>.
              Until then you can cancel and everything comes back  -  videos, followers, all of it.
            </p>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => { setBusy(false); window.location.href = "/feed"; }} className="st-btn st-btn--secondary">
                Continue deletion
              </button>
              <button type="button" onClick={onCancelDeletion} disabled={busy} className="st-btn">
                {busy ? "Cancelling…" : "Cancel deletion"}
              </button>
            </div>
            <p className="pt-3 text-micro text-ink-3 flex items-center gap-1.5">
              <ShieldCheck size={13} /> You can also cancel anytime from Settings → Account.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
