"use client";

import { useState } from "react";
import { useContent } from "@/lib/use-content";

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
  const { entries: t } = useContent({
    "billing.elite_switch_title": "Switch to Elite?",
    "billing.elite_switch_body": "You are currently on {plan}. Switching gives you Elite for {until}.",
    "billing.elite_switch_until_granted": "the granted period",
    "billing.elite_switch_warn":
      "{plan} will no longer be available. You will not be able to switch back, and any remaining {plan} time is not refunded or carried over.",
    "billing.elite_switch_check": "I understand {plan} will be given up.",
    "billing.elite_switch_keep": "Keep {plan}",
    "billing.elite_switch_confirm": "Switch to Elite",
    "billing.elite_switching": "Switching…",
  });
  if (!open) return null;

  const until = validUntil
    ? new Date(validUntil).toLocaleDateString("en-IN")
    : t["billing.elite_switch_until_granted"];

  const body = t["billing.elite_switch_body"]
    .replace("{plan}", currentPlanName)
    .replace("{until}", until);
  const warn = t["billing.elite_switch_warn"].replaceAll("{plan}", currentPlanName);
  const check = t["billing.elite_switch_check"].replace("{plan}", currentPlanName);
  const keep = t["billing.elite_switch_keep"].replace("{plan}", currentPlanName);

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
          {t["billing.elite_switch_title"]}
        </h3>

        <div id="elite-switch-body" className="sub-dlgBody">
          <p className="sub-dlgText">
            {body}
          </p>
          <p className="sub-dlgWarn">
            {warn}
          </p>
        </div>

        <label className="sub-dlgCheck">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            disabled={busy}
          />
          <span>{check}</span>
        </label>

        <div className="sub-dlgActions">
          <button
            type="button"
            className="sub-btn sub-btn--secondary"
            onClick={onCancel}
            disabled={busy}
          >
            {keep}
          </button>
          <button
            type="button"
            className="sub-btn sub-btn--primary"
            onClick={onConfirm}
            disabled={!acknowledged || busy}
          >
            {busy ? t["billing.elite_switching"] : t["billing.elite_switch_confirm"]}
          </button>
        </div>
      </div>
    </div>
  );
}
