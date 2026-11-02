import { apiErrorMessage } from "@/lib/api-error";

/**
 * The one request path every MFA call goes through.
 *
 * MfaClient used to hand-roll this six times  -  one fetch per transition, each
 * with its own `res.ok` check, its own `apiErrorMessage(json.error, fallback)`
 * and its own `catch`. The copies had already drifted: five surfaced a server
 * error, the sixth (`load`) swallowed it, and every failure that was NOT an
 * HTTP status (offline, DNS, a captive-portal HTML page where JSON was
 * expected) reported differently depending on which copy the user hit.
 *
 * Routing all six through one function makes that drift unrepresentable while
 * keeping every existing error string byte-identical: the caller still supplies
 * its own fallback copy, and a caller with no `errorSink` still says nothing.
 *
 * Security note: this helper carries NO credential, no TOTP secret and no
 * recovery code. It only serialises what the caller already had in state and
 * hands the parsed response back. The server remains the sole authority on
 * whether a code is valid  -  nothing here can turn a rejected code into a
 * successful one.
 */

export const MFA_ENDPOINT = "/api/auth/mfa";

/** What a caller sees when the request never produced a usable response. */
export const CONNECTION_ERROR = "Connection error. Try again.";

/** The PATCH verbs the MFA route accepts. Mirrors /api/auth/mfa's union. */
export type MfaAction =
  | "verify"
  | "disable"
  | "recovery-codes"
  | EmailAction;

/** The email-code subset of the MFA actions. */
export type EmailAction = "email-enable-start" | "email-enable" | "email-disable";

export type MfaRequestOptions<T> = {
  method: "GET" | "POST" | "PATCH";
  /** Omit for the calls that send no body (GET, POST start-setup). */
  body?: Record<string, unknown>;
  /**
   * Where a failure writes its message. OMIT to fail silently  -  used by the
   * state read, which must not paint an error over a section that has nothing
   * to show yet.
   */
  errorSink?: (message: string) => void;
  /**
   * Copy to show when the server sent no usable message. Required whenever an
   * `errorSink` is present: without it there is no caller-authored wording to
   * fall back to, so the failure is reported as silent rather than invented.
   */
  fallback?: string;
  /**
   * Extra payload check on top of the HTTP status. The route answers 200 for
   * "the code was wrong", so `verify` and `recovery-codes` have to read the
   * body before they can call the transition a success. A 200 that fails this
   * is reported exactly like a non-2xx, which is what every call site did.
   */
  accept?: (json: T) => boolean;
};

export type MfaResponse<T> = { ok: true; json: T } | { ok: false; json: null };

/** Response bodies the MFA route returns, per transition. */
export type BeginSetupResponse = {
  enabled?: boolean;
  secret?: string;
  otpauthUrl?: string;
  emailOtpEnabled?: boolean;
};

export type VerifyResponse = { success?: boolean };

export type RecoveryCodesResponse = { codes?: string[] };

export type EmailOtpResponse = { emailOtpEnabled?: boolean };

/**
 * Call the MFA endpoint, parse the body, and route every failure mode to
 * exactly one place.
 *
 * Never rejects: callers get `{ ok: false }` for a non-2xx status, a payload
 * their own `accept` check refused, an unparseable body (which is how a proxy
 * or captive-portal page arrives) and a thrown network error alike, so no
 * `try/catch` is needed around the call.
 */
export async function mfaRequest<T = Record<string, unknown>>(
  options: MfaRequestOptions<T>
): Promise<MfaResponse<T>> {
  const { method, body, errorSink, fallback, accept } = options;

  try {
    const res = await fetch(MFA_ENDPOINT, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    });

    const json = await res.json();
    const accepted = res.ok && (accept ? accept(json as T) : true);

    if (!accepted) {
      const serverError = (json as { error?: unknown } | null)?.error;
      if (errorSink && fallback) errorSink(apiErrorMessage(serverError, fallback));
      return { ok: false, json: null };
    }

    return { ok: true, json: json as T };
  } catch {
    // Offline, DNS failure, or a body that was not JSON at all. The code the
    // user typed is still valid, so nothing is cleared  -  only the wording
    // changes.
    errorSink?.(CONNECTION_ERROR);
    return { ok: false, json: null };
  }
}