"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";

/**
 * Resend the signup confirmation link. Never reveals whether the address has
 * an account (GoTrue answers the same either way, and so does our copy).
 */
export function VerifyEmailResend() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || state === "busy") return;
    setState("busy");
    try {
      await createClient().auth.resend({ type: "signup", email: email.trim() });
    } catch {
      // Deliberately swallowed  -  same response either way, no enumeration.
    }
    setState("done");
  };

  if (state === "done") {
    return (
      <p className="au-verifySub" role="status">
        If this address is new, a fresh confirmation link is on its way. It can take a minute to arrive.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="au-verifyResend" noValidate>
      <input
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="Email address"
        aria-label="Email address"
        className="au-input"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        {...MASK_SENSITIVE_FIELDS}
      />
      <button type="submit" className="au-btn au-btn--secondary" disabled={state === "busy"}>
        {state === "busy" ? "Sending..." : "Resend confirmation link"}
      </button>
    </form>
  );
}
