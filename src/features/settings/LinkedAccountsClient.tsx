"use client";

import { useCallback, useEffect, useState } from "react";
import { GoogleIcon } from "@/features/auth/AuthShared";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api-error";
import { Link as LinkIcon, Unlink } from "lucide-react";
import "@/features/settings/settings.css";

type Provider = {
  provider: string;
  identityId: string;
  email: string | null;
};

type LinkedData = {
  providers: Provider[];
  hasPassword: boolean;
  currentEmail: string;
};

export function LinkedAccountsClient() {
  const { toast } = useToast();
  const [data, setData] = useState<LinkedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [linking, setLinking] = useState(false);
  const [unlinking, setUnlinking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/linked-accounts");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const linkGoogle = useCallback(async () => {
    setLinking(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/linked-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(apiErrorMessage(json.error, "Could not start linking"));
      } else {
        toast("Redirecting to Google…");
      }
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setLinking(false);
    }
  }, [toast]);

  const unlinkProvider = useCallback(async (provider: string) => {
    if (!confirm(`Unlink ${provider} from your account?`)) return;

    setUnlinking(provider);
    setError(null);
    try {
      const res = await fetch("/api/auth/linked-accounts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(apiErrorMessage(json.error, "Could not unlink"));
      } else {
        toast(`${provider} unlinked`);
        await load();
      }
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setUnlinking(null);
    }
  }, [load, toast]);

  const hasGoogle = data?.providers.some((p) => p.provider === "google") ?? false;

  return (
    <section className="st-section">
      <h2 className="st-section-head">Linked accounts</h2>
      <div className="st-card" style={{ padding: 16 }}>
        <p className="st-help">
          Manage the accounts you use to sign in to Getnayi.
        </p>

        {error && (
          <p className="st-errorText" role="alert">
            {error}
          </p>
        )}

        {data?.hasPassword && (
          <div className="st-row st-row--static">
            <span className="st-row-left">
              <span className="st-icon-circle">
                <LinkIcon size={20} className="text-ink-3" />
              </span>
              <span className="st-row-body">
                <span className="st-row-title">Email & password</span>
                <span className="st-row-sub">{data.currentEmail}</span>
              </span>
            </span>
          </div>
        )}

        <div className="st-row st-row--static">
          <span className="st-row-left">
            <span className="st-icon-circle">
              <GoogleIcon />
            </span>
            <span className="st-row-body">
              <span className="st-row-title">Google</span>
              {hasGoogle && data?.providers.find((p) => p.provider === "google") && (
                <span className="st-row-sub">
                  {data.providers.find((p) => p.provider === "google")!.email ?? ""}
                </span>
              )}
            </span>
          </span>
          <span className="st-row-right">
            {hasGoogle ? (
              <button
                type="button"
                className="st-btn st-btn--ghost st-btn--sm"
                onClick={() => unlinkProvider("google")}
                disabled={unlinking === "google"}
              >
                {unlinking === "google" ? "Unlinking…" : "Unlink"}
              </button>
            ) : (
              <button type="button" className="st-btn st-btn--sm" onClick={linkGoogle} disabled={linking}>
                {linking ? "Linking…" : "Link"}
              </button>
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
