import { NextResponse, type NextRequest } from "next/server";

const GATE_COOKIE = "gn_admin_gate";
const GATE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// Secret unlock link: /gate?key=<ADMIN_ACCESS_KEY>
// Only a visitor who knows the key receives the gate cookie. Without it the
// whole admin app returns 404 (middleware). The key itself never leaks.
export function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key") ?? "";
  const expected = process.env.ADMIN_ACCESS_KEY ?? "";

  if (!expected || !key || key !== expected) {
    return new NextResponse("Not found", { status: 404 });
  }

  const res = NextResponse.redirect(new URL("/dashboard", request.nextUrl.origin));
  res.cookies.set(GATE_COOKIE, key, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GATE_MAX_AGE,
  });
  return res;
}
