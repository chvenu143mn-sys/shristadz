import { NextResponse, type NextRequest } from "next/server";

// Path-based routing only - domain redirection for admin panel
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Redirect /admin paths to admin subdomain (domain split)
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL ?? "https://admin.getnayi.com";
    const url = new URL(pathname, adminUrl);
    url.search = request.nextUrl.search;
    return NextResponse.redirect(url);
  }

  // No auth logic here - each route handles its own authentication
  return NextResponse.next({ request });
}

export const config = {
  matcher: [
    "/((?!api/|_next/|favicon.ico|manifest.json|.*\\.).*)",
  ],
};
