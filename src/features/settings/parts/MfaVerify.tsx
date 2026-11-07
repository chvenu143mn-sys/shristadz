"use client";

import { Check, Copy } from "lucide-react";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";

export function MfaVerify({
  secret,
  otpauthUrl,
  verifyCode,
  onVerifyCodeChange,
  onConfirm,
  onCancel,
  verifying,
  copying,
  onCopySecret,
  error,
}: {
  secret?: string;
  otpauthUrl?: string;
  verifyCode: string;
  onVerifyCodeChange: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  verifying: boolean;
  copying: boolean;
  onCopySecret: () => void;
  error: string | null;
}) {
  return (
    <div className="pt-3">
      <p className="st-help">
        Add this secret to your authenticator app (Google Authenticator, 1Password, Authy…), then enter the 6-digit code to confirm.
      </p>
      <div className="mt-3 rounded-rsm border border-line bg-bg p-3" {...MASK_SENSITIVE_FIELDS}>
        <code className="block break-all font-mono text-micro text-ink">{secret}</code>
        <button type="button" className="st-btn st-btn--ghost st-btn--sm mt-2" onClick={onCopySecret}>
          {copying ? <Check size={14} className="text-success" /> : <Copy size={14} />}
          {copying ? "Copied" : "Copy secret"}
        </button>
      </div>
      {otpauthUrl && (
        <p className="st-help mt-2 break-all" {...MASK_SENSITIVE_FIELDS}>
          Manual entry: <code className="text-ink-2">{otpauthUrl}</code>
        </p>
      )}
      <label className="st-field mt-3">
        <span className="st-label">Confirm 6-digit code</span>
        <input
          type="text"
          value={verifyCode}
          onChange={(e) => onVerifyCodeChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          placeholder="000000"
          className="st-input"
          {...MASK_SENSITIVE_FIELDS}
        />
      </label>
      <div className="st-actionsRow">
        <button type="button" className="st-btn st-btn--secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="st-btn"
          onClick={onConfirm}
          disabled={verifying || !verifyCode || verifyCode.length < 6}
        >
          {verifying ? "Enabling…" : "Enable MFA"}
        </button>
      </div>
      {error && <p className="st-errorText" role="alert">{error}</p>}
    </div>
  );
}
