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

export const REQUEST_ID_HEADER = "x-request-id";

/** Echo the request id minted by middleware; falls back to a fresh id when absent. */
export function requestId(request: Request): string {
  return request.headers.get(REQUEST_ID_HEADER) ?? crypto.randomUUID();
}

/** JSON error response carrying the request id so client reports can be traced. */
export function apiError(
  request: Request,
  message: string,
  status = 500,
  code = "INTERNAL"
): NextResponse {
  return NextResponse.json(
    { error: { code, message, requestId: requestId(request) } },
    { status }
  );
}
