"use client";
import { useState } from "react";
export function LandingForm({ variant }: { variant: string }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "loading" || status === "done") return;
    setStatus("loading");
    try {
      const res = await fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, source: "landing", variant }) });
      if (res.ok) setStatus("done"); else setStatus("error");
    } catch { setStatus("error"); }
  }
  if (status === "done") {
    return <div className="ln-success"><p className="ln-success-title">You&apos;re on the list.</p><p className="ln-success-sub">We&apos;ll message you the moment Getnayi opens. Dekho, phir kharido.</p></div>;
  }
  return (
    <form onSubmit={onSubmit} className="ln-form">
      <div className="ln-form-row">
        <input type="email" required placeholder="Your email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="ln-input" />
        <button type="submit" disabled={status === "loading"} className="ln-btn">{status === "loading" ? "Joining…" : "Join the waitlist"}</button>
      </div>
      <p className="ln-micro">{status === "error" ? "Something went wrong — try again" : "Free early access. No spam, ever."}</p>
    </form>
  );
}
