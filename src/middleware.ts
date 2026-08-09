import { NextResponse, type NextRequest } from "next/server";
import { REQUEST_ID_HEADER } from "@/lib/http";

// Path-based routing only - domain redirection for admin panel.
// Also mints a per-request id (x-request-id) on every response so API errors are traceable.
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestId =
    request.headers.get(REQUEST_ID_HEADER) ?? crypto.randomUUID();

  // Redirect /admin paths to admin subdomain (domain split)
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL ?? "https://admin.getnayi.com";
    const url = new URL(pathname, adminUrl);
    url.search = request.nextUrl.search;
    const res = NextResponse.redirect(url);
    res.headers.set(REQUEST_ID_HEADER, requestId);
    return res;
  }

  // No auth logic here - each route handles its own authentication
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set(REQUEST_ID_HEADER, requestId);
  return res;
}

export const config = {
  matcher: [
    "/((?!_next/|favicon.ico|manifest.json|.*\\.).*)",
  ],
};
