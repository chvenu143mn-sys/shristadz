"use client";

import { Shield, ShieldOff, Check, RefreshCw, Mail } from "lucide-react";
import { MASK_SENSITIVE_FIELDS } from "@/lib/privacy-masking";
import { useMfaFlow } from "@/features/settings/useMfaFlow";
import { MfaEnroll } from "@/features/settings/parts/MfaEnroll";
import { MfaVerify } from "@/features/settings/parts/MfaVerify";
import { MfaRecoveryCodes } from "@/features/settings/parts/MfaRecoveryCodes";
import "@/features/settings/settings.css";

export function MfaClient() {
  const {
    state,
    loading,
    verifyCode,
    setVerifyCode,
    disableCode,
    setDisableCode,
    error,
    verifying,
    disabling,
    recoveryCodes,
    generateBusy,
    copying,
    emailCode,
    setEmailCode,
    emailSent,
    emailBusy,
    emailError,
    emailConfirmOff,
    setEmailConfirmOff,
    beginSetup,
    confirmSetup,
    disableMfa,
    generateCodes,
    copySecret,
    copyCodes,
    emailCall,
  } = useMfaFlow();

  if (loading && !state) {
    return (
      <section className="st-section">
        <h2 className="st-section-head">Two-factor authentication</h2>
        <div className="st-card" style={{ padding: 24, textAlign: "center" }}>
          <p className="text-micro text-ink-3">Checking your security…</p>
        </div>
      </section>
    );
  }

  return (
    <section className="st-section">
      <h2 className="st-section-head">Two-factor authentication</h2>
      <div className="st-card" style={{ padding: 20 }}>
        <div className="flex items-center gap-2.5">
          {state?.enabled ? (
            <Shield className="h-5 w-5 text-success" />
          ) : (
            <ShieldOff className="h-5 w-5 text-ink-3" />
          )}
          <h3 className="text-label font-semibold text-ink">Authenticator app (TOTP)</h3>
          <span className={state?.enabled ? "st-planStatus st-planStatus--ok ml-auto gap-1" : "st-planStatus ml-auto"}>
            {state?.enabled ? (
              <>
                <Check size={12} />
                On
              </>
            ) : (
              "Off"
            )}
          </span>
        </div>

        {error && (
          <p className="st-errorText" role="alert">
            {error}
          </p>
        )}

        {state?.enabled ? (
          <div className="pt-3">
            <div className="flex items-start gap-2.5" role="status">
              <Check size={16} className="mt-0.5 flex-none text-success" />
              <div className="min-w-0">
                <p className="text-label font-semibold text-ink">Two-factor authentication enabled</p>
                <p className="st-help">
                  Your account is protected by your authenticator app. Enter a code below to
                  turn it off.
                </p>
              </div>
            </div>
            <div className="pt-3">
              <label className="st-field">
                <span className="st-label">6-digit code</span>
                <input
                  type="text"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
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
                <button type="button" className="st-btn st-btn--secondary" onClick={() => setDisableCode("")}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="st-btn"
                  onClick={disableMfa}
                  disabled={disabling || !disableCode || disableCode.length < 6}
                >
                  {disabling ? "Disabling…" : "Disable MFA"}
                </button>
              </div>
            </div>

            {!recoveryCodes && (
              <button
                type="button"
                className="st-btn st-btn--secondary mt-4 w-full"
                onClick={generateCodes}
                disabled={generateBusy || !disableCode || disableCode.length < 6}
              >
                {generateBusy ? (
                  <>
                    <RefreshCw size={14} className="mr-1 animate-spin" />
                    Generating…
                  </>
                ) : (
                  "Generate recovery codes"
                )}
              </button>
            )}

            {recoveryCodes && (
              <MfaRecoveryCodes codes={recoveryCodes} copying={copying} onCopy={copyCodes} />
            )}
          </div>
        ) : state?.secret || state?.otpauthUrl ? (
          <MfaVerify
            secret={state?.secret}
            otpauthUrl={state?.otpauthUrl}
            verifyCode={verifyCode}
            onVerifyCodeChange={setVerifyCode}
            onConfirm={confirmSetup}
            onCancel={() => setVerifyCode("")}
            verifying={verifying}
            copying={copying}
            onCopySecret={copySecret}
            error={error}
          />
        ) : (
          <MfaEnroll onBeginSetup={beginSetup} />
        )}
      </div>

      <div className="st-card" style={{ padding: 20, marginTop: 12 }}>
        <div className="flex items-center gap-2.5">
          <Mail className={state?.emailOtpEnabled ? "h-5 w-5 text-success" : "h-5 w-5 text-ink-3"} />
          <h3 className="text-label font-semibold text-ink">Email code</h3>
          <span className={state?.emailOtpEnabled ? "st-planStatus st-planStatus--ok ml-auto gap-1" : "st-planStatus ml-auto"}>
            {state?.emailOtpEnabled ? (
              <>
                <Check size={12} />
                On
              </>
            ) : (
              "Off"
            )}
          </span>
        </div>
        <p className="st-help pt-2">
          Get a 6-digit code by email at sign-in. Works everywhere, nothing to install  -  a good
          backup for your authenticator app.
        </p>

        {emailError && (
          <p className="st-errorText" role="alert">
            {emailError}
          </p>
        )}

        {state?.emailOtpEnabled ? (
          <div className="pt-3">
            {!emailConfirmOff ? (
              <>
                <div className="flex items-start gap-2.5" role="status">
                  <Check size={16} className="mt-0.5 flex-none text-success" />
                  <div className="min-w-0">
                    <p className="text-label font-semibold text-ink">Email codes enabled</p>
                    <p className="st-help">
                      A 6-digit verification code will be sent to your email address each time
                      you sign in.
                    </p>
                  </div>
                </div>
                <div className="st-actionsRow">
                  <button
                    type="button"
                    className="st-btn st-btn--secondary"
                    onClick={() => setEmailConfirmOff(true)}
                    disabled={emailBusy}
                  >
                    Turn off
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-label font-semibold text-ink">Turn off email codes?</p>
                <p className="st-help" style={{ marginTop: 4 }}>
                  Two-step verification will continue through your authenticator app. You can
                  re-enable email codes at any time.
                </p>
                <div className="st-actionsRow">
                  <button
                    type="button"
                    className="st-btn st-btn--secondary"
                    onClick={() => setEmailConfirmOff(false)}
                    disabled={emailBusy}
                  >
                    Keep enabled
                  </button>
                  <button
                    type="button"
                    className="st-btn st-btn--destructive"
                    onClick={() => emailCall("email-disable")}
                    disabled={emailBusy}
                  >
                    {emailBusy ? "Turning off…" : "Turn off"}
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="pt-3">
            {emailSent && (
              <label className="st-field">
                <span className="st-label">Enter the 6-digit code</span>
                <input
                  type="text"
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="000000"
                  className="st-input"
                  {...MASK_SENSITIVE_FIELDS}
                />
              </label>
            )}
            <div className="st-actionsRow">
              {emailSent && (
                <button
                  type="button"
                  className="st-btn st-btn--secondary"
                  onClick={() => emailCall("email-enable-start")}
                  disabled={emailBusy}
                >
                  Resend code
                </button>
              )}
              <button
                type="button"
                className="st-btn st-btn--primary"
                onClick={() =>
                  emailSent ? emailCall("email-enable", emailCode) : emailCall("email-enable-start")
                }
                disabled={emailBusy || (emailSent && emailCode.length < 6)}
              >
                {emailBusy ? "Working..." : emailSent ? "Verify and turn on" : "Turn on email codes"}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
