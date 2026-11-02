"use client";

import { useState } from "react";

interface EliteSwitchDialogProps {
  open: boolean;
  currentPlanName: string;
  validUntil: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

/**
 * The one irreversible action in the funnel. A Silver/Gold holder keeps that
 * plan  -  and its limits  -  until they press "Switch", so this dialog states the
 * cost plainly: the old plan does not come back, and nothing is refunded or
 * carried over.
 */
export function EliteSwitchDialog({
  open,
  currentPlanName,
  validUntil,
  onConfirm,
  onCancel,
  busy = false,
}: EliteSwitchDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  if (!open) return null;

  return (
    <div className="sub-dlgOverlay" role="presentation" onClick={busy ? undefined : onCancel}>
      <div
        className="sub-dlg"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="elite-switch-title"
        aria-describedby="elite-switch-body"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="elite-switch-title" className="sub-dlgTitle">
          Switch to Elite?
        </h3>

        <div id="elite-switch-body" className="sub-dlgBody">
          <p className="sub-dlgText">
            You are currently on <strong>{currentPlanName}</strong>. Switching gives you Elite for
            {validUntil ? ` until ${new Date(validUntil).toLocaleDateString("en-IN")}` : " the granted period"}.
          </p>
          <p className="sub-dlgWarn">
            {currentPlanName} will no longer be available. You will not be able to switch back, and
            any remaining {currentPlanName} time is not refunded or carried over.
          </p>
        </div>

        <label className="sub-dlgCheck">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            disabled={busy}
          />
          <span>I understand {currentPlanName} will be given up.</span>
        </label>

        <div className="sub-dlgActions">
          <button
            type="button"
            className="sub-btn sub-btn--secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Keep {currentPlanName}
          </button>
          <button
            type="button"
            className="sub-btn sub-btn--primary"
            onClick={onConfirm}
            disabled={!acknowledged || busy}
          >
            {busy ? "Switching…" : "Switch to Elite"}
          </button>
        </div>
      </div>
    </div>
  );
}
