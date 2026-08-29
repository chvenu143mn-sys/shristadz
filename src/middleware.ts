import { NextResponse, type NextRequest } from "next/server";

// No auth logic here - each route handles its own authentication.
// Stamps the request path so server components (requireAuth in src/lib/routes.ts)
// can redirect back to the originally requested page after login.
export function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|manifest.json|.*\\.).*)"],
};
