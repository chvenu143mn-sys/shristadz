"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Supabase dashboard-triggered password resets ignore the app's redirect URL
// and always land on the Site URL (which is / or /feed). The supabase-js
// client fires a PASSWORD_RECOVERY event in that exact moment, no matter
// which URL Supabase chose  -  so we listen for it globally and steer the
// user to /reset-password before they see the feed.
const SAFE_PATHS = ["/reset-password", "/forgot-password", "/login", "/signup"];

export function RecoveryInterceptor() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (SAFE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;

    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        router.replace("/reset-password");
      }
    });
    return () => subscription.unsubscribe();
  }, [pathname, router]);

  return null;
}
