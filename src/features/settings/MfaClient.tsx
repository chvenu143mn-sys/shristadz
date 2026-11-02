"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Shield, ShieldOff, Copy, Check, RefreshCw, Mail } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import {
  mfaRequest,
  type BeginSetupResponse,
  type EmailAction,
  type EmailOtpResponse,
  type RecoveryCodesResponse,
  type VerifyResponse,
} from "@/features/settings/mfa-api";
import "@/features/settings/settings.css";

type MfaState = {
  enabled: boolean;
  hasSecret: boolean;
  emailOtpEnabled?: boolean;
  otpauthUrl?: string;
  secret?: string;
};

function legacyCopy(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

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
      // Silent by contract: a failed state read leaves the section in its
      // "not set up" shape rather than painting an error over it.
      const res = await mfaRequest<MfaState>({ method: "GET" });
      if (res.ok && !cancelledRef.current) setState(res.json);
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
    const res = await mfaRequest<BeginSetupResponse>({
      method: "POST",
      errorSink: setError,
      fallback: "Could not start MFA setup",
    });
    if (!res.ok) return;
    const json = res.json;
    setState((s) => ({
      enabled: json.enabled ?? false,
      hasSecret: true,
      secret: json.secret,
      otpauthUrl: json.otpauthUrl,
      emailOtpEnabled: json.emailOtpEnabled ?? s?.emailOtpEnabled ?? false,
    }));
  }, []);

  const confirmSetup = useCallback(async () => {
    if (!verifyCode) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await mfaRequest<VerifyResponse>({
        method: "PATCH",
        body: { action: "verify", code: verifyCode },
        errorSink: setError,
        fallback: "Verification failed",
        // The route answers 200 for a rejected code, so the body decides.
        accept: (json) => Boolean(json.success),
      });
      if (res.ok) {
        toast("Two-factor authentication is now on");
        setState((s) => s && { ...s, enabled: true });
        setVerifyCode("");
      }
    } finally {
      setVerifying(false);
    }
  }, [verifyCode, toast]);

  const disableMfa = useCallback(async () => {
    if (!disableCode) return;
    setDisabling(true);
    setError(null);
    try {
      const res = await mfaRequest({
        method: "PATCH",
        body: { action: "disable", code: disableCode },
        errorSink: setError,
        fallback: "Could not disable MFA",
      });
      if (res.ok) {
        toast("Two-factor authentication is now off");
        setState((s) => s && { ...s, enabled: false, secret: undefined, otpauthUrl: undefined });
        setDisableCode("");
      }
    } finally {
      setDisabling(false);
    }
  }, [disableCode, toast]);

  const generateCodes = useCallback(async () => {
    if (!verifyCode && !disableCode) return;
    setGenerateBusy(true);
    setError(null);
    try {
      const res = await mfaRequest<RecoveryCodesResponse>({
        method: "PATCH",
        body: { action: "recovery-codes", code: verifyCode || disableCode },
        errorSink: setError,
        fallback: "Could not generate recovery codes",
        accept: (json) => Boolean(json.codes),
      });
      if (res.ok) {
        setRecoveryCodes(res.json.codes as string[]);
        toast("Recovery codes generated  -  save them now");
      }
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
      const ok = legacyCopy(state.secret);
      if (ok) {
        setCopying(true);
        setTimeout(() => setCopying(false), 1500);
      } else {
        toast("Copy failed  -  select the code manually");
      }
    }
  }, [state?.secret, toast]);

  const copyCodes = useCallback(async () => {
    if (!recoveryCodes) return;
    const text = recoveryCodes.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopying(true);
      setTimeout(() => setCopying(false), 1500);
    } catch {
      const ok = legacyCopy(text);
      if (ok) {
        setCopying(true);
        setTimeout(() => setCopying(false), 1500);
      } else {
        toast("Copy failed  -  select the codes manually");
      }
    }
  }, [recoveryCodes, toast]);

  const emailCall = useCallback(
    async (action: EmailAction, code?: string) => {
      setEmailBusy(true);
      setEmailError(null);
      try {
        const res = await mfaRequest<EmailOtpResponse>({
          method: "PATCH",
          body: { action, code },
          errorSink: setEmailError,
          fallback: "Something went wrong",
        });
        if (!res.ok) return;
        if (action === "email-enable-start") {
          setEmailSent(true);
          toast("Code sent  -  check your inbox");
          return;
        }
        setState((s) => (s ? { ...s, emailOtpEnabled: res.json.emailOtpEnabled } : s));
        setEmailCode("");
        setEmailSent(false);
        setEmailConfirmOff(false);
        toast(action === "email-enable" ? "Email codes are now on" : "Email codes are now off");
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
                  Save these now  -  they let you sign in if you lose your phone:
                </p>
                <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-micro text-ink">
                  {recoveryCodes.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
                <div className="pt-3">
                  <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={copyCodes}>
                    {copying ? <Check size={14} className="text-success" /> : <Copy size={14} />}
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
                {copying ? <Check size={14} className="text-success" /> : <Copy size={14} />}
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
