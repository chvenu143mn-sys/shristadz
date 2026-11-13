"use client";

import { useContext } from "react";
import { ConsentContext } from "@/providers/consent-context";

/**
 * Subtle guardian confirmation for under-18 accounts. Renders nothing for
 * adults. When shown, it is a quiet, plain-language line — no warnings, no
 * jargon — so a minor can complete the flow with one parent/guardian tick.
 *
 * Reads consent context tolerantly: without a provider (unit render), the
 * component treats the account as an adult and renders nothing. In the app,
 * the provider always exists, so real under-18 accounts see the line.
 */
export function MinorConfirmation({
  value,
  onChange,
  minor,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  /**
   * Server-computed under-18 flag. When provided, it is authoritative and
   * overrides the async consent-context read, so the checkbox renders even if
   * the /api/me fetch has not resolved (or a provider race left isMinor false).
   */
  minor?: boolean;
}) {
  const ctx = useContext(ConsentContext);
  const isMinor = minor ?? ctx?.isMinor ?? false;
  if (!isMinor) return null;

  return (
    <label
      style={{
        display: "flex",
        gap: 8,
        alignItems: "flex-start",
        marginTop: 12,
        cursor: "pointer",
      }}
    >
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
        style={{ marginTop: 2 }}
      />
      <span style={{ fontSize: 13, color: "var(--sh-ink2)", lineHeight: 1.45 }}>
        I confirm that my parent or guardian has reviewed Getnayi&apos;s Terms
        and Privacy Policy and consents to my use of the app.
      </span>
    </label>
  );
}
