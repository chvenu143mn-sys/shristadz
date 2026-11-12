"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PauseCircle } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { reactivateMyAccount } from "@/lib/account-lifecycle";
import { signOut } from "@/lib/supabase/actions";
import { resetAnalytics } from "@/services/analytics";
import { invalidateFlowRole } from "@/lib/flow/client-role";
import "@/features/settings/settings.css";

export default function ReactivateClient() {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onReactivate() {
    setBusy(true);
    setError("");
    const res = await reactivateMyAccount();
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't reactivate. Try again.");
      return;
    }
    toast("Welcome back. Account reactivated");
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
            <PauseCircle size={22} className="text-save" />
            <h1 className="st-cardTitle" style={{ fontSize: 17 }}>
              Your account is deactivated
            </h1>
          </div>
          <p className="st-cardBody">
            Your profile and videos are hidden. Reactivate to pick up right where you left off.
            Nothing has been deleted.
          </p>
          {error && <p className="st-errorText">{error}</p>}
          <div className="st-actionsRow">
            <button type="button" onClick={onReactivate} disabled={busy} className="st-btn st-btn--primary">
              {busy ? "Reactivating…" : "Reactivate account"}
            </button>
            <button type="button" onClick={onSignOut} className="st-btn st-btn--secondary">
              Stay deactivated
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
