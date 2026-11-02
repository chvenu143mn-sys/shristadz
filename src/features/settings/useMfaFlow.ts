"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/lib/ui/Toast";
import {
  mfaRequest,
  type BeginSetupResponse,
  type EmailAction,
  type EmailOtpResponse,
  type RecoveryCodesResponse,
  type VerifyResponse,
} from "@/features/settings/mfa-api";

export type MfaState = {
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

/**
 * The MFA enrolment state machine, lifted out of the render surface.
 *
 * Six transitions, each one write path - `load`, `beginSetup`, `confirmSetup`,
 * `disableMfa`, `generateCodes` and `emailCall` - plus the two clipboard
 * actions. Every request routes through the single `mfaRequest` helper, so no
 * failure mode can drift per call site. This hook owns state only; the
 * `parts/` components render it and the `MfaClient` boundary composes them.
 */
export function useMfaFlow() {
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

  return {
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
  };
}
