"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { cancelAccountDeletion } from "@/lib/account-lifecycle";
import { signOut } from "@/lib/supabase/actions";
import { resetAnalytics } from "@/services/analytics";
import { invalidateFlowRole } from "@/lib/flow/client-role";
import "@/features/settings/settings.css";

export default function PendingClient({ purgeAt }: { purgeAt: string | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const purgeDate = purgeAt
    ? new Date(purgeAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
    : "in 30 days";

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
    router.replace("/feed");
  }

  async function onSignOut() {
    invalidateFlowRole();
    resetAnalytics();
    await signOut();
  }

  return (
    <main className="st-root" style={{ minHeight: "100dvh" }}>
      <div className="st-page" style={{ paddingTop: 64 }}>
        <section className="st-card" style={{ padding: 20 }}>
          <div className="flex items-center gap-2.5 pb-2">
            <CalendarClock size={22} className="text-save" />
            <h1 className="st-cardTitle" style={{ fontSize: 17 }}>
              Your account is scheduled for deletion
            </h1>
          </div>
          <p className="st-cardBody">
            Permanent deletion date: <strong>{purgeDate}</strong>. Until then, you can cancel and
            everything comes back: videos, followers, all of it.
          </p>
          {error && <p className="st-errorText">{error}</p>}
          <div className="st-actionsRow">
            <button type="button" onClick={onCancel} disabled={busy} className="st-btn st-btn--primary">
              {busy ? "Restoring…" : "Restore account"}
            </button>
            <button type="button" onClick={onSignOut} className="st-btn st-btn--secondary">
              Sign out for now
            </button>
          </div>
          <p className="pt-4 text-micro" style={{ color: "var(--st-ink-3)" }}>
            Continue deletion simply by doing nothing. After the date above, the account is permanently removed.
          </p>
        </section>
      </div>
    </main>
  );
}
