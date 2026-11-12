"use client";

import { Check, Copy } from "lucide-react";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";

export function MfaRecoveryCodes({
  codes,
  copying,
  onCopy,
}: {
  codes: string[];
  copying: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="mt-4 rounded-rsm border border-line bg-surface-2 p-3">
      <p className="text-micro text-ink-2">
        Save these now  -  they let you sign in if you lose your phone:
      </p>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-micro text-ink" {...MASK_SENSITIVE_FIELDS}>
        {codes.map((c, i) => (
          <li key={i}>{c}</li>
        ))}
      </ul>
      <div className="pt-3">
        <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={onCopy}>
          {copying ? <Check size={14} className="text-success" /> : <Copy size={14} />}
          {copying ? "Copied" : "Copy all"}
        </button>
      </div>
    </div>
  );
}
