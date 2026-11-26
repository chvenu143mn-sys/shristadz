"use client";

import { useState } from "react";
import { ChevronLeft, MessageSquareQuote } from "lucide-react";
import { useBack } from "@/hooks/useBack";
import { useContent } from "@/lib/use-content";
import "@/features/settings/settings.css";
import { Turnstile } from "@/lib/ui/Turnstile";

const MESSAGE_MIN = 10;
const MESSAGE_MAX = 1500;

export function FeedbackClient() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const goBack = useBack("/settings");
  const { entries: t } = useContent({
    "ui.back_label": "Back",
    "settings.feedback_topbar": "Feedback",
    "settings.feedback_done_title": "Thanks - feedback sent",
    "settings.feedback_done_sub": "We read every message and will follow up via email if needed.",
    "settings.feedback_back_settings": "Back to settings",
    "settings.feedback_more": "Send more feedback",
    "settings.feedback_send_head": "Send feedback",
    "settings.feedback_intro": "Something broken, an idea, or something you love - tell us what happened and where.",
    "settings.feedback_label": "Your feedback",
    "settings.feedback_placeholder": "On the video page, the like button stopped responding after…",
    "settings.feedback_count": "{used}/{max} characters",
    "settings.feedback_send": "Send feedback",
    "settings.feedback_sending": "Sending...",
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = message.trim();
    if (text.length < MESSAGE_MIN) {
      setError(`Tell us a little more  -  at least ${MESSAGE_MIN} characters.`);
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          turnstileToken: turnstileToken ?? undefined,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBusy(false);
        setError(typeof json?.error === "string" ? json.error : "Couldn't send your feedback. Try again in a few minutes.");
        return;
      }
      setBusy(false);
      setDone(true);
    } catch {
      setBusy(false);
      setError("Couldn't send your feedback. Check your connection and try again.");
    }
  };

  if (done) {
    return (
      <div className="st-root">
        <header className="st-topbar">
          <div className="st-topbar-left">
            <button type="button" onClick={goBack} aria-label={t["ui.back_label"]} className="st-backbtn">
              <ChevronLeft size={22} strokeWidth={2} />
            </button>
            <h1 className="st-topbar-title">{t["settings.feedback_topbar"]}</h1>
          </div>
        </header>
        <div className="st-shell" style={{ maxWidth: 560 }}>
          <section className="st-section" style={{ marginTop: 24 }}>
            <div className="st-card" style={{ padding: 20, textAlign: "center" }}>
              <MessageSquareQuote size={26} style={{ color: "var(--color-accent)" }} />
              <h2 className="st-section-head" style={{ marginTop: 10 }}>{t["settings.feedback_done_title"]}</h2>
              <p className="st-help" style={{ marginTop: 6 }}>
                {t["settings.feedback_done_sub"]}
              </p>
              <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                <button type="button" onClick={goBack} className="st-btn st-btn--secondary" style={{ flex: 1 }}>
                  {t["settings.feedback_back_settings"]}
                </button>
                <button type="button" onClick={() => setDone(false)} className="st-btn st-btn--primary" style={{ flex: 1 }}>
                  {t["settings.feedback_more"]}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" onClick={goBack} aria-label={t["ui.back_label"]} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.feedback_topbar"]}</h1>
        </div>
      </header>
      <div className="st-shell" style={{ maxWidth: 560 }}>
      <section className="st-section" style={{ marginTop: 24 }}>
        <h2 className="st-section-head">{t["settings.feedback_send_head"]}</h2>
        <p className="st-help" style={{ marginTop: 6, marginBottom: 14 }}>
          {t["settings.feedback_intro"]}
        </p>
        <form onSubmit={submit} className="st-feedbackForm">
          <label className="st-field">
            <span className="st-label">{t["settings.feedback_label"]}</span>
            <textarea
              className="st-input"
              style={{ height: "auto", minHeight: 140, resize: "vertical", padding: 12, lineHeight: 1.5 }}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (error) setError(null);
              }}
              maxLength={MESSAGE_MAX}
              placeholder={t["settings.feedback_placeholder"]}
              name="message"
            />
          </label>
          <p className="st-help" style={{ marginTop: 6 }}>
            {t["settings.feedback_count"]
              .replace("{used}", String(message.trim().length))
              .replace("{max}", String(MESSAGE_MAX))}
          </p>
          {error && (
            <p className="st-error" role="alert" style={{ marginTop: 8 }}>
              {error}
            </p>
          )}
          <Turnstile onToken={setTurnstileToken} />
          <button type="submit" className="st-btn st-btn--primary st-btn--full" disabled={busy} style={{ marginTop: 12 }}>
            {busy ? t["settings.feedback_sending"] : t["settings.feedback_send"]}
          </button>
        </form>
      </section>
      </div>
    </div>
  );
}
