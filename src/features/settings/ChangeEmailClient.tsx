"use client";

import { useState, useCallback } from "react";
import { useToast } from "@/lib/ui/Toast";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";
import { apiErrorMessage } from "@/lib/api-error";
import { Mail } from "lucide-react";
import "@/features/settings/settings.css";

export function ChangeEmailClient({ currentEmail }: { currentEmail: string }) {
  const { toast } = useToast();
  const [newEmail, setNewEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async () => {
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(apiErrorMessage(json.error, "Could not update email."));
      } else {
        toast("Confirmation sent to the new email address");
        setNewEmail("");
      }
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setLoading(false);
    }
  }, [newEmail, toast]);

  return (
    <section className="st-section">
      <h2 className="st-section-head">Email address</h2>
      <div className="st-card" style={{ padding: 16 }}>
        <div className="st-row st-row--static">
          <span className="st-row-left">
            <span className="st-icon-circle">
              <Mail size={20} className="text-ink-3" />
            </span>
            <span className="st-row-body">
              <span className="st-row-title">Current email</span>
              <span className="st-row-sub">{currentEmail}</span>
            </span>
          </span>
        </div>

        <div className="pt-3">
          <label className="st-field">
            <span className="st-label">New email address</span>
            <input
              type="email"
              autoComplete="email"
              name="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="name@example.com"
              className="st-input"
              maxLength={254}
              {...MASK_SENSITIVE_FIELDS}
            />
          </label>
          {error && <p className="st-errorText" role="alert">{error}</p>}
          <p className="st-help mt-1">
            A confirmation link will be sent to the new address.
          </p>
          <div className="st-actionsRow">
            <button
              type="button"
              className="st-btn st-btn--secondary"
              onClick={() => setNewEmail("")}
              disabled={loading || !newEmail}
            >
              Cancel
            </button>
            <button
              type="button"
              className="st-btn"
              onClick={submit}
              disabled={loading || !newEmail || newEmail.length < 3}
            >
              {loading ? "Sending…" : "Send confirmation"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}