"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Trash2, CalendarClock } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { requestAccountDeletion, cancelAccountDeletion } from "@/lib/account-lifecycle";
import { signOut } from "@/lib/supabase/actions";
import { resetAnalytics } from "@/services/analytics";
import "@/features/settings/settings.css";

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
  const [confirmText, setConfirmText] = useState("");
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
    toast("Deletion cancelled — your account is back");
    router.refresh();
  }

  async function onSignOut() {
    resetAnalytics();
    await signOut();
  }

  return (
    <main className="st-root" style={{ minHeight: "100dvh" }}>
      <header className="st-topbar">
        <div className="st-topbar-left">
          <Link href="/feed" aria-label="Back" className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <h1 className="st-topbar-title">Delete account</h1>
        </div>
      </header>

      <div className="st-page" style={{ paddingTop: 16 }}>
        {stage === "info" && (
          <section className="st-card" style={{ padding: 20 }}>
            <p className="st-cardTitle">We&apos;re sorry to see you go</p>
            <div className="st-cardBody">
              <p>Deleting is permanent after a 30-day grace window — until then everything can come back.</p>
              <ul className="st-list">
                <li><strong>Profile</strong> — permanently removed.</li>
                <li><strong>Videos</strong> — deleted, including files on our CDN.</li>
                <li><strong>Followers, likes, saves, comments</strong> — removed.</li>
                <li><strong>Notifications &amp; devices</strong> — cleared.</li>
                <li><strong>Creator / brand info</strong> — removed.</li>
              </ul>
              <p>
                Some records — security, legal and financial — are retained where the law requires,
                and no longer identify you. See our <a href="/privacy" className="st-link">privacy policy</a>.
              </p>
              <p>
                Only need quiet instead? <Link href="/settings/notifications" className="st-link">Pause notifications</Link> or
                deactivate from <strong>Settings → Account</strong> — both are reversible and keep your videos.
              </p>
            </div>
            <div className="st-actionsRow">
              <Link href="/settings/account" className="st-btn st-btn--secondary">Keep my account</Link>
              <button type="button" onClick={onRequest} disabled={busy} className="st-btn st-btn--destructive">
                {busy ? "Starting…" : "Continue to deletion"}
              </button>
            </div>
            {error && <p className="st-errorText">{error}</p>}
          </section>
        )}

        {stage === "confirm" && (
          <section className="st-card" style={{ padding: 20 }}>
            <div className="flex items-center gap-2.5 pb-2">
              <CalendarClock size={22} className="text-amber-400" />
              <p className="st-cardTitle" style={{ fontSize: 17 }}>
                Your account is scheduled for deletion
              </p>
            </div>
            <p className="st-cardBody">
              Permanent deletion date: <strong>{purgeDate ?? "in 30 days"}</strong>. Until then you can
              cancel and everything comes back — videos, followers, all of it.
            </p>
            {error && <p className="st-errorText">{error}</p>}
            <div className="st-actionsRow">
              <button type="button" onClick={onSignOut} className="st-btn st-btn--secondary">
                Sign out for now
              </button>
              <button type="button" onClick={onCancel} disabled={busy} className="st-btn st-btn--primary">
                {busy ? "Restoring…" : "Cancel deletion"}
              </button>
            </div>
            <p className="pt-4 text-micro" style={{ color: "var(--st-ink-3)" }}>
              Continue deletion simply by doing nothing — after the date above the account is permanently removed.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
