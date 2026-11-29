import { NextResponse } from "next/server";

export function sharedCacheHeaders(opts: {
  ttlSeconds: number;
  swrSeconds?: number;
  varyCookie?: boolean;
}): HeadersInit {
  const swr = opts.swrSeconds ?? Math.min(opts.ttlSeconds * 2, 600);
  const headers: Record<string, string> = {
    "Cache-Control": `public, s-maxage=${opts.ttlSeconds}, stale-while-revalidate=${swr}`,
  };
  if (opts.varyCookie) headers["Vary"] = "Cookie";
  return headers;
}

export function noStoreHeaders(): HeadersInit {
  return { "Cache-Control": "no-store" };
}

export function applyHeaders(res: NextResponse, headers: HeadersInit): NextResponse {
  const merged = new Headers(headers);
  for (const [key, value] of merged.entries()) {
    if (key.toLowerCase() === "vary") {
      const existing = res.headers.get("vary");
      res.headers.set("vary", existing ? `${existing}, ${value}` : value);
    } else {
      res.headers.set(key, value);
    }
  }
  return res;
}

export const REQUEST_ID_HEADER = "x-gn-rid";

export function requestId(request: Request): string {
  return request.headers.get(REQUEST_ID_HEADER) ?? crypto.randomUUID();
}

const DEFAULT_ERROR_CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  402: "PAYMENT_REQUIRED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  410: "GONE",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "UNPROCESSABLE",
  429: "RATE_LIMITED",
  500: "INTERNAL",
  502: "BAD_GATEWAY",
  503: "UNAVAILABLE",
  504: "TIMEOUT",
};

/**
 * The one JSON error shape every `/api` route returns:
 * `{ error: "<human message>", code: "<STABLE_CODE>" }`.
 *
 * `error` stays a plain string so the long-standing client contract
 * (`apiErrorMessage(json.error, fallback)`) keeps working unchanged, while
 * `code` is the sibling a client switches on. Callers that need a specific code
 * pass the third argument; otherwise it is derived from the status so a handler
 * can branch on `code` without the route having to name one.
 *
 * The correlation id rides the `x-gn-rid` response header, stamped by
 * `src/middleware.ts` on every `/api/*` response — inside a route handler there
 * is no synchronous way to read the request, so it is not duplicated here.
 */
export function jsonError(
  message: string,
  status = 500,
  code?: string,
  extra?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    {
      ...extra,
      error: message,
      code: code ?? DEFAULT_ERROR_CODES[status] ?? "ERROR",
    },
    { status }
  );
}
