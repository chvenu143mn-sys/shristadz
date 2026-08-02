import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PATHS = ["/upload", "/settings", "/saved", "/profile/edit", "/admin"];
const ADMIN_PATH = "/admin";
const ADMIN_PUBLIC = ["/admin/login"];

export async function middleware(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isAdminArea = pathname.startsWith(ADMIN_PATH);
  const isAdminPublic = ADMIN_PUBLIC.some((p) => pathname.startsWith(p));
  const isProtected =
    PROTECTED_PATHS.some((p) => pathname.startsWith(p)) && !(isAdminArea && isAdminPublic);

  if (isProtected && !user) {
    const url = request.nextUrl.clone();
    url.pathname = isAdminArea ? "/admin/login" : "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (isAdminArea && isAdminPublic && user) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (isAdminArea && !isAdminPublic && user) {
    const role = user.user_metadata?.role;
    const isAdminClaim = user.app_metadata?.isAdmin === true || role === "ADMIN";
    if (!isAdminClaim) {
      const adminClient = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll() {},
          },
        }
      );
      const { data: dbUser } = await adminClient
        .from("User")
        .select("isAdmin, role")
        .eq("id", user.id)
        .single();
      if (!dbUser || (!dbUser.isAdmin && dbUser.role !== "ADMIN")) {
        const url = request.nextUrl.clone();
        url.pathname = "/feed";
        url.search = "";
        return NextResponse.redirect(url);
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api/|_next/|favicon.ico|manifest.json|.*\\.).*)",
  ],
};
