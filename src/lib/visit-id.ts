import type { NextRequest, NextResponse } from "next/server";

export const VISIT_ID_COOKIE = "gn_sid";

/** Stable per-browser attribution id for outbound clicks. Generated lazily. */
export function visitIdFrom(request: NextRequest): string {
  const existing = request.cookies.get(VISIT_ID_COOKIE)?.value;
  return existing && /^[0-9a-f-]{36}$/i.test(existing) ? existing : crypto.randomUUID();
}

export function withVisitCookie(response: NextResponse, sid: string): void {
  response.cookies.set(VISIT_ID_COOKIE, sid, {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}
