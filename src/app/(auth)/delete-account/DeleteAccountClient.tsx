"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, CalendarClock } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { requestAccountDeletion, cancelAccountDeletion } from "@/lib/account-lifecycle";
import { signOut } from "@/lib/supabase/actions";
import { resetAnalytics } from "@/services/analytics";
import { invalidateFlowRole } from "@/lib/flow/client-role";
import { AuthBrand } from "@/features/auth/AuthShared";
import "@/features/auth/auth.css";

export default function DeleteAccountClient({
  status,
  purgeAt,
}: {
  status: string;
  purgeAt: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [stage, setStage] = useState<"info" | "confirm">(status === "DELETION_PENDING" ? "confirm" : "info");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const purgeDate = purgeAt
    ? new Date(purgeAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
    : null;

  async function onRequest() {
    setBusy(true);
    setError("");
    const res = await requestAccountDeletion();
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't start deletion. Try again.");
      return;
    }
    setStage("confirm");
    router.refresh();
  }

  async function onCancel() {
    setBusy(true);
    setError("");
    const res = await cancelAccountDeletion();
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't cancel. Try again.");
      return;
    }
    toast("Deletion cancelled. Your account is back");
    router.refresh();
  }

  async function onSignOut() {
    invalidateFlowRole();
    resetAnalytics();
    await signOut();
  }

  return (
    <main className="au-root">
      <div className="au-backRow">
        <Link href="/feed" aria-label="Back" className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </Link>
      </div>

      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">Delete account</h1>
            <p className="au-sub">
              {stage === "info"
                ? "We're sorry to see you go."
                : "Your account is scheduled for deletion."}
            </p>
          </div>

          {stage === "info" && (
            <section className="au-card">
              <div className="au-form">
                <p className="au-sub" style={{ textAlign: "left" }}>
                  Deleting is permanent after 30 days. Until then everything can come back.
                </p>
                <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.6, color: "var(--au-ink-2)" }}>
                  <li><strong>Profile</strong> permanently removed.</li>
                  <li><strong>Videos</strong> removed permanently.</li>
                  <li><strong>Followers, likes, saves, comments</strong> removed.</li>
                  <li><strong>Notifications &amp; devices</strong> cleared.</li>
                  <li><strong>Creator / brand info</strong> removed.</li>
                </ul>
                <p className="au-caption" style={{ marginTop: 0, textAlign: "left" }}>
                  Some records, such as security, legal and financial, are retained where the law requires,
                  and no longer identify you. See our <Link href="/privacy" className="au-link">privacy policy</Link>.
                </p>
                <p className="au-caption" style={{ marginTop: 0, textAlign: "left" }}>
                  Only need quiet instead? <Link href="/settings/notifications" className="au-link">Pause notifications</Link> or
                  deactivate from <strong>Settings → Account</strong>. Both are reversible and keep your videos.
                </p>
                {error && <p className="au-error" role="alert">{error}</p>}
                <Link href="/settings/account" className="au-btn au-btn--secondary">Keep my account</Link>
                <button type="button" onClick={onRequest} disabled={busy} className="au-btn au-btn--danger">
                  {busy ? "Starting…" : "Continue to deletion"}
                </button>
              </div>
            </section>
          )}

          {stage === "confirm" && (
            <section className="au-card">
              <div className="au-form">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <CalendarClock size={22} strokeWidth={1.75} style={{ color: "var(--au-ink-2)", flex: "none" }} />
                  <p className="au-sub" style={{ textAlign: "left", margin: 0 }}>
                    Permanent deletion date: <strong>{purgeDate ?? "in 30 days"}</strong>. Until then you can
                    cancel and everything comes back: videos, followers, all of it.
                  </p>
                </div>
                {error && <p className="au-error" role="alert">{error}</p>}
                <button type="button" onClick={onCancel} disabled={busy} className="au-btn au-btn--primary">
                  {busy ? "Restoring…" : "Cancel deletion"}
                </button>
                <button type="button" onClick={onSignOut} className="au-btn au-btn--secondary">
                  Sign out for now
                </button>
                <p className="au-caption" style={{ textAlign: "left" }}>
                  Continue deletion simply by doing nothing. After the date above, the account is permanently removed.
                </p>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
