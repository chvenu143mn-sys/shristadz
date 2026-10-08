"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Shield, ShieldOff, Copy, Check, RefreshCw, Mail } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api-error";
import "@/features/settings/settings.css";

type MfaState = {
  enabled: boolean;
  hasSecret: boolean;
  emailOtpEnabled?: boolean;
  otpauthUrl?: string;
  secret?: string;
};

export function MfaClient() {
  const { toast } = useToast();
  const [state, setState] = useState<MfaState | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifyCode, setVerifyCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [generateBusy, setGenerateBusy] = useState(false);
  const [copying, setCopying] = useState(false);
  const [emailCode, setEmailCode] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailConfirmOff, setEmailConfirmOff] = useState(false);

  const cancelledRef = useRef(false);

  const load = useCallback(async () => {
    cancelledRef.current = false;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/mfa");
      if (res.ok) {
        const json = await res.json();
        if (cancelledRef.current) return;
        setState(json);
      }
    } catch {
      // ignore
    } finally {
      if (!cancelledRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => {
      cancelledRef.current = true;
    };
  }, [load]);

  const beginSetup = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) {
        setState((s) => ({
          enabled: json.enabled ?? false,
          hasSecret: true,
          secret: json.secret,
          otpauthUrl: json.otpauthUrl,
          emailOtpEnabled: json.emailOtpEnabled ?? s?.emailOtpEnabled ?? false,
        }));
      } else {
        setError(apiErrorMessage(json.error, "Could not start MFA setup"));
      }
    } catch {
      setError("Connection error. Try again.");
    }
  }, []);

  const confirmSetup = useCallback(async () => {
    if (!verifyCode) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", code: verifyCode }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast("Two-factor authentication is now on");
        setState((s) => s && { ...s, enabled: true });
        setVerifyCode("");
      } else {
        setError(apiErrorMessage(json.error, "Verification failed"));
      }
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setVerifying(false);
    }
  }, [verifyCode, toast]);

  const disableMfa = useCallback(async () => {
    if (!disableCode) return;
    setDisabling(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disable", code: disableCode }),
      });
      const json = await res.json();
      if (res.ok) {
        toast("Two-factor authentication is now off");
        setState((s) => s && { ...s, enabled: false, secret: undefined, otpauthUrl: undefined });
        setDisableCode("");
      } else {
        setError(apiErrorMessage(json.error, "Could not disable MFA"));
      }
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setDisabling(false);
    }
  }, [disableCode, toast]);

  const generateCodes = useCallback(async () => {
    if (!verifyCode && !disableCode) return;
    setGenerateBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "recovery-codes", code: verifyCode || disableCode }),
      });
      const json = await res.json();
      if (res.ok && json.codes) {
        setRecoveryCodes(json.codes);
        toast("Recovery codes generated — save them now");
      } else {
        setError(apiErrorMessage(json.error, "Could not generate recovery codes"));
      }
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setGenerateBusy(false);
    }
  }, [verifyCode, disableCode, toast]);

  const copySecret = useCallback(async () => {
    if (!state?.secret) return;
    try {
      await navigator.clipboard.writeText(state.secret);
      setCopying(true);
      setTimeout(() => setCopying(false), 1500);
    } catch {
      // manual copy fallback
    }
  }, [state?.secret]);

  const copyCodes = useCallback(async () => {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopying(true);
      setTimeout(() => setCopying(false), 1500);
    } catch {}
  }, [recoveryCodes]);

  const emailCall = useCallback(
    async (action: "email-enable-start" | "email-enable" | "email-disable", code?: string) => {
      setEmailBusy(true);
      setEmailError(null);
      try {
        const res = await fetch("/api/auth/mfa", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, code }),
        });
        const json = await res.json();
        if (!res.ok) {
          setEmailError(apiErrorMessage(json.error, "Something went wrong"));
          return;
        }
        if (action === "email-enable-start") {
          setEmailSent(true);
          toast("Code sent — check your inbox");
          return;
        }
        setState((s) => (s ? { ...s, emailOtpEnabled: json.emailOtpEnabled } : s));
        setEmailCode("");
        setEmailSent(false);
        setEmailConfirmOff(false);
        toast(action === "email-enable" ? "Email codes are now on" : "Email codes are now off");
      } catch {
        setEmailError("Connection error. Try again.");
      } finally {
        setEmailBusy(false);
      }
    },
    [toast]
  );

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
            <Shield className="h-5 w-5 text-emerald-400" />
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
              <Check size={16} className="mt-0.5 flex-none text-emerald-400" />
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
              <div className="mt-4 rounded-rsm border border-line bg-surface-2 p-3">
                <p className="text-micro text-ink-2">
                  Save these now — they let you sign in if you lose your phone:
                </p>
                <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-micro text-ink">
                  {recoveryCodes.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
                <div className="pt-3">
                  <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={copyCodes}>
                    {copying ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    {copying ? "Copied" : "Copy all"}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : state?.secret || state?.otpauthUrl ? (
          <div className="pt-3">
            <p className="st-help">
              Add this secret to your authenticator app (Google Authenticator, 1Password, Authy…), then enter the 6-digit code to confirm.
            </p>
            <div className="mt-3 rounded-rsm border border-line bg-bg p-3">
              <code className="block break-all font-mono text-micro text-ink">{state?.secret}</code>
              <button type="button" className="st-btn st-btn--ghost st-btn--sm mt-2" onClick={copySecret}>
                {copying ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                {copying ? "Copied" : "Copy secret"}
              </button>
            </div>
            {state?.otpauthUrl && (
              <p className="st-help mt-2 break-all">
                Manual entry: <code className="text-ink-2">{state.otpauthUrl}</code>
              </p>
            )}
            <label className="st-field mt-3">
              <span className="st-label">Confirm 6-digit code</span>
              <input
                type="text"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                className="st-input"
              />
            </label>
            <div className="st-actionsRow">
              <button type="button" className="st-btn st-btn--secondary" onClick={() => setVerifyCode("")}>
                Cancel
              </button>
              <button
                type="button"
                className="st-btn"
                onClick={confirmSetup}
                disabled={verifying || !verifyCode || verifyCode.length < 6}
              >
                {verifying ? "Enabling…" : "Enable MFA"}
              </button>
            </div>
            {error && <p className="st-errorText" role="alert">{error}</p>}
          </div>
        ) : (
          <div className="pt-3">
            <p className="st-help">Two-factor authentication is not enabled on your account.</p>
            <button type="button" className="st-btn st-btn--primary mt-3" onClick={beginSetup}>
              Set up MFA
            </button>
          </div>
        )}
      </div>

      <div className="st-card" style={{ padding: 20, marginTop: 12 }}>
        <div className="flex items-center gap-2.5">
          <Mail className={state?.emailOtpEnabled ? "h-5 w-5 text-emerald-400" : "h-5 w-5 text-ink-3"} />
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
          Get a 6-digit code by email at sign-in. Works everywhere, nothing to install — a good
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
                  <Check size={16} className="mt-0.5 flex-none text-emerald-400" />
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
