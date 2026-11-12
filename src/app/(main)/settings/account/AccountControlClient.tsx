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
import { invalidateFlowRole } from "@/lib/flow/client-role";
import "@/features/settings/settings.css";
import { useContent } from "@/lib/use-content";

const LEAVE_REASONS = [
  "settings.account_reason_1",
  "settings.account_reason_2",
  "settings.account_reason_3",
  "settings.account_reason_4",
  "settings.account_reason_5",
  "settings.account_reason_6",
  "settings.account_reason_7",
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
  const { entries: t } = useContent({
    "ui.back_label": "Back",
    "settings.cancel": "Cancel",
    "settings.continue": "Continue",
    "settings.account_topbar": "Account",
    "settings.account_deactivated_title": "Account deactivated",
    "settings.account_deactivated_body": "Your profile and videos are hidden. Reactivate whenever you're ready - everything is exactly as you left it.",
    "settings.account_reactivating": "Reactivating…",
    "settings.account_reactivate": "Reactivate account",
    "settings.account_download_title": "Download your data",
    "settings.account_download_body": "Get a copy of everything on your account - profile, videos, comments, likes, saves, and activity. One JSON file.",
    "settings.account_export": "Export my data",
    "settings.account_ownership_title": "Account ownership & control",
    "settings.account_ownership_body": "Take a break or leave for good. Both are self-service - no need to contact support.",
    "settings.account_deactivate": "Deactivate account",
    "settings.account_temporary": "Temporary",
    "settings.account_delete": "Delete account",
    "settings.account_permanent": "Permanent",
    "settings.account_deactivate_info_title": "Deactivate your account",
    "settings.account_deactivate_info_intro": "Deactivating is temporary. Here's what happens:",
    "settings.account_deactivate_b1": "Your profile and videos are hidden from other users.",
    "settings.account_deactivate_b2": "You can come back anytime - sign in and reactivate.",
    "settings.account_deactivate_b3": "Nothing is deleted. Your content stays exactly as it is.",
    "settings.account_deactivate_b4": "This is not permanent deletion.",
    "settings.account_deactivate_confirm_title": "Deactivate account?",
    "settings.account_deactivate_confirm_body": "You'll be signed out now. Your profile stays hidden until you sign back in and reactivate.",
    "settings.account_deactivating": "Deactivating…",
    "settings.account_delete_info_title": "Delete your Getnayi account",
    "settings.account_delete_info_intro": "Deleting is permanent after a 30-day grace window. Here's what happens to:",
    "settings.account_delete_b1": "Profile - permanently removed.",
    "settings.account_delete_b2": "Videos & posts - deleted, including files on our CDN.",
    "settings.account_delete_b3": "Followers & following - all connections removed.",
    "settings.account_delete_b4": "Likes, saves, comments - removed or hidden from others.",
    "settings.account_delete_b5": "Notifications - cleared.",
    "settings.account_delete_b6": "Creator / brand info & product associations - removed.",
    "settings.account_delete_retention_prefix": "Some records - like security logs and legal/financial records where the law requires - may be kept for a period per our ",
    "settings.account_delete_retention_link": "retention policy",
    "settings.account_delete_retention_suffix": ". They no longer identify you personally.",
    "settings.account_reason_title": "Why are you leaving?",
    "settings.account_reason_body": "Optional - it helps us improve. Skipping is fine.",
    "settings.account_reason_1": "Taking a break",
    "settings.account_reason_2": "Not finding useful content",
    "settings.account_reason_3": "Too many notifications",
    "settings.account_reason_4": "Privacy concerns",
    "settings.account_reason_5": "Technical problems",
    "settings.account_reason_6": "I don't use Getnayi anymore",
    "settings.account_reason_7": "Other",
    "settings.account_skip": "Skip",
    "settings.account_reauth_title": "Verify it's you",
    "settings.account_reauth_body": "Because deletion is permanent, confirm your identity first.",
    "settings.account_password_label": "Password",
    "settings.account_password_placeholder": "Your password",
    "settings.account_back": "Back",
    "settings.account_verifying": "Verifying…",
    "settings.account_verify": "Verify",
    "settings.account_final_title": "Delete your Getnayi account permanently?",
    "settings.account_final_body": "This starts permanent deletion. You have 30 days to change your mind - after that your account and content cannot be recovered.",
    "settings.account_type_delete_label": "Type DELETE to confirm",
    "settings.account_type_delete_placeholder": "DELETE",
    "settings.account_keep": "Keep my account",
    "settings.account_delete_starting": "Starting…",
    "settings.account_export_reauth_title": "Confirm it's you",
    "settings.account_export_reauth_body": "Your export contains everything on your account, so confirm your password first.",
    "settings.account_exporting": "Exporting…",
    "settings.account_export_btn": "Export",
    "settings.account_pending_title": "Your account is scheduled for deletion",
    "settings.account_pending_body": "Permanent deletion date: {date}. Until then you can cancel and everything comes back - videos, followers, all of it.",
    "settings.account_pending_continue": "Continue deletion",
    "settings.account_pending_cancelling": "Cancelling…",
    "settings.account_pending_cancel": "Cancel deletion",
    "settings.account_pending_footnote": "You can also cancel anytime from Settings → Account.",
  });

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
    invalidateFlowRole();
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
      setError(res.status === 401 ? "Enter your password to continue." : "That password is incorrect.");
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
            aria-label={t["ui.back_label"]}
            onClick={() => (stage.s === "home" ? router.push("/settings") : setStage({ s: "home" }))}
            className="st-backbtn"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.account_topbar"]}</h1>
        </div>
      </header>

      <div className="st-page st-page-pad">
        {stage.s === "home" && (
          <div className="flex flex-col gap-4">
            {status === "DEACTIVATED" ? (
              <section className="st-card">
                <p className="st-cardTitle">{t["settings.account_deactivated_title"]}</p>
                <p className="st-cardBody">{t["settings.account_deactivated_body"]}</p>
                <div className="pt-3">
                  <button type="button" onClick={onReactivate} disabled={busy} className="st-btn">
                    {busy ? t["settings.account_reactivating"] : t["settings.account_reactivate"]}
                  </button>
                </div>
              </section>
            ) : (
              <section className="st-card">
                <p className="st-cardTitle">{t["settings.account_download_title"]}</p>
                <p className="st-cardBody">{t["settings.account_download_body"]}</p>
                <div className="pt-3">
                  <button type="button" onClick={onExport} className="st-btn">
                    <Download size={16} /> {t["settings.account_export"]}
                  </button>
                </div>
              </section>
            )}

            {status === "ACTIVE" && (
              <section className="st-card">
                <p className="st-cardTitle">{t["settings.account_ownership_title"]}</p>
                <p className="st-cardBody">{t["settings.account_ownership_body"]}</p>
                <div className="flex flex-col gap-2 pt-3">
                  <button type="button" onClick={() => setStage({ s: "deactivate-info" })} className="st-row st-row--btn">
                    <span className="st-row-left">
                      <span className="st-icon-circle"><PauseCircle size={18} /></span>
                      <span className="st-row-title">{t["settings.account_deactivate"]}</span>
                    </span>
                    <span className="st-row-value">{t["settings.account_temporary"]}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage({ s: "delete-info" })}
                    className="st-row st-row--btn st-row--danger"
                  >
                    <span className="st-row-left">
                      <span className="st-icon-circle"><Trash2 size={18} /></span>
                      <span className="st-row-title">{t["settings.account_delete"]}</span>
                    </span>
                    <span className="st-row-value">{t["settings.account_permanent"]}</span>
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
            <p className="st-cardTitle">{t["settings.account_deactivate_info_title"]}</p>
            <div className="st-cardBody">
              <p>{t["settings.account_deactivate_info_intro"]}</p>
              <ul className="st-list">
                <li>{t["settings.account_deactivate_b1"]}</li>
                <li>{t["settings.account_deactivate_b2"]}</li>
                <li>{t["settings.account_deactivate_b3"]}</li>
                <li>{t["settings.account_deactivate_b4"]}</li>
              </ul>
            </div>
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                {t["settings.cancel"]}
              </button>
              <button type="button" onClick={() => setStage({ s: "deactivate-confirm" })} className="st-btn">
                {t["settings.continue"]}
              </button>
            </div>
          </section>
        )}

        {stage.s === "deactivate-confirm" && (
          <section className="st-card">
            <p className="st-cardTitle">{t["settings.account_deactivate_confirm_title"]}</p>
            <p className="st-cardBody">{t["settings.account_deactivate_confirm_body"]}</p>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                {t["settings.cancel"]}
              </button>
              <button type="button" onClick={onDeactivateConfirm} disabled={busy} className="st-btn">
                {busy ? t["settings.account_deactivating"] : t["settings.account_deactivate"]}
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-info" && (
          <section className="st-card">
            <p className="st-cardTitle">{t["settings.account_delete_info_title"]}</p>
            <div className="st-cardBody">
              <p>{t["settings.account_delete_info_intro"]}</p>
              <ul className="st-list">
                <li>{t["settings.account_delete_b1"]}</li>
                <li>{t["settings.account_delete_b2"]}</li>
                <li>{t["settings.account_delete_b3"]}</li>
                <li>{t["settings.account_delete_b4"]}</li>
                <li>{t["settings.account_delete_b5"]}</li>
                <li>{t["settings.account_delete_b6"]}</li>
              </ul>
              <p className="pt-2">
                {t["settings.account_delete_retention_prefix"]}
                <a href="/privacy" className="st-link">{t["settings.account_delete_retention_link"]}</a>
                {t["settings.account_delete_retention_suffix"]}
              </p>
            </div>
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                {t["settings.cancel"]}
              </button>
              <button type="button" onClick={() => setStage({ s: "delete-reason" })} className="st-btn">
                {t["settings.continue"]}
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-reason" && (
          <section className="st-card">
            <p className="st-cardTitle">{t["settings.account_reason_title"]}</p>
            <p className="st-cardBody">{t["settings.account_reason_body"]}</p>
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
                  <span>{t[r]}</span>
                </label>
              ))}
            </div>
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "delete-reauth" })} className="st-btn st-btn--secondary">
                {t["settings.account_skip"]}
              </button>
              <button type="button" onClick={() => setStage({ s: "delete-reauth" })} className="st-btn">
                {t["settings.continue"]}
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-reauth" && (
          <section className="st-card">
            <p className="st-cardTitle">{t["settings.account_reauth_title"]}</p>
            <p className="st-cardBody">{t["settings.account_reauth_body"]}</p>
            <div className="pt-2">
              <label className="st-field">
                <span className="st-label">{t["settings.account_password_label"]}</span>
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
                  placeholder={t["settings.account_password_placeholder"]}
                  {...MASK_SENSITIVE_FIELDS}
                />
              </label>
            </div>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "delete-info" })} className="st-btn st-btn--secondary">
                {t["settings.account_back"]}
              </button>
              <button type="button" onClick={onVerifyPassword} disabled={busy} className="st-btn">
                {busy ? t["settings.account_verifying"] : t["settings.account_verify"]}
              </button>
            </div>
          </section>
        )}

        {stage.s === "delete-final" && (
          <section className="st-card">
            <p className="st-cardTitle">{t["settings.account_final_title"]}</p>
            <p className="st-cardBody">{t["settings.account_final_body"]}</p>
            <div className="pt-2">
              <label className="st-field">
                <span className="st-label">{t["settings.account_type_delete_label"]}</span>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => {
                    setConfirmText(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder={t["settings.account_type_delete_placeholder"]}
                  aria-label={t["settings.account_type_delete_label"]}
                  className="st-input"
                  autoComplete="off"
                />
              </label>
            </div>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => setStage({ s: "home" })} className="st-btn st-btn--secondary">
                {t["settings.account_keep"]}
              </button>
              <button
                type="button"
                onClick={onRequestDeletion}
                disabled={busy || confirmText.trim().toUpperCase() !== "DELETE"}
                className="st-btn st-btn--destructive"
              >
                {busy ? t["settings.account_delete_starting"] : t["settings.account_delete"]}
              </button>
            </div>
          </section>
        )}

        {stage.s === "export-reauth" && (
          <section className="st-card">
            <p className="st-cardTitle">{t["settings.account_export_reauth_title"]}</p>
            <p className="st-cardBody">{t["settings.account_export_reauth_body"]}</p>
            <div className="pt-2">
              <label className="st-field">
                <span className="st-label">{t["settings.account_password_label"]}</span>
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
                  placeholder={t["settings.account_password_placeholder"]}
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
                {t["settings.cancel"]}
              </button>
              <button type="button" className="st-btn" disabled={busy} onClick={onExportConfirm}>
                {busy ? t["settings.account_exporting"] : t["settings.account_export_btn"]}
              </button>
            </div>
          </section>
        )}

        {stage.s === "pending" && (
          <section className="st-card">
            <div className="flex items-center gap-2.5 pb-2">
              <CalendarClock size={20} className="text-save" />
              <p className="st-cardTitle">{t["settings.account_pending_title"]}</p>
            </div>
            <p className="st-cardBody">
              {t["settings.account_pending_body"].replace("{date}", purgeDate ?? "soon")}
            </p>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={() => { setBusy(false); window.location.href = "/feed"; }} className="st-btn st-btn--secondary">
                {t["settings.account_pending_continue"]}
              </button>
              <button type="button" onClick={onCancelDeletion} disabled={busy} className="st-btn">
                {busy ? t["settings.account_pending_cancelling"] : t["settings.account_pending_cancel"]}
              </button>
            </div>
            <p className="pt-3 text-micro text-ink-3 flex items-center gap-1.5">
              <ShieldCheck size={13} /> {t["settings.account_pending_footnote"]}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
