import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

const PUBLIC_PATHS = ["/login", "/auth/callback"];

// Secret-link gate: the admin panel only renders for a browser that holds the
// HttpOnly cookie issued by the unlock link (/gate?key=...). Anyone who
// guesses the URL sees a 404. No cookie is set until ADMIN_ACCESS_KEY matches.
const GATE_COOKIE = "gn_admin_gate";

export async function middleware(request: NextRequest) {
  const { pathname, origin } = request.nextUrl;

  // The unlock link itself must be reachable without the gate cookie.
  if (pathname.startsWith("/gate")) {
    return NextResponse.next();
  }

  const gateKey = process.env.ADMIN_ACCESS_KEY;
  if (gateKey) {
    const cookie = request.cookies.get(GATE_COOKIE)?.value;
    if (cookie !== gateKey) {
      // Hide the app entirely - it looks like the domain doesn't host it.
      return new NextResponse("Not found", {
        status: 404,
        headers: { "X-Robots-Tag": "noindex, nofollow" },
      });
    }
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", origin));
  }
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  // Security: never trust user-editable claims (user_metadata) for admin gating.
  // The database is the single source of truth for isAdmin/role.
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    return NextResponse.next({ request });
  }
  const adminClient = createServerClient(
    supabaseUrl,
    serviceRoleKey,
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
    const mainSite = process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "https://getnayi.com";
    return NextResponse.redirect(`${mainSite}?from=admin`);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
