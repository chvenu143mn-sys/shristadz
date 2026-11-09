import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { brandState, getAccountPaths } from "@/lib/account-paths";
import { colors as C, radius as R } from "@/design-system";

export const dynamic = "force-dynamic";

export default async function BrandManagePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const paths = await getAccountPaths(user.id);
  if (paths.role !== "BRAND") redirect("/settings");

  const supabase = await createClient();
  const { data } = await supabase.rpc("get_my_brand_application");
  const app = Array.isArray(data) && data[0] ? data[0] : null;
  const row = brandState(paths.role, paths.brandApplication, paths.brandProfileComplete);

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "16px 20px 48px", color: C.ink }}>
      <h1 style={{ fontSize: 32, lineHeight: 1.15, fontWeight: 750, letterSpacing: "-0.025em", margin: "0 0 6px" }}>
        Brand manage
      </h1>
      <p style={{ fontSize: 14, color: C.ink3, margin: "0 0 28px" }}>
        {row.label} · @{user.username}
      </p>

      <section style={{ display: "grid", gap: 16, marginBottom: 24 }}>
        <div style={{ border: `1px solid ${C.line}`, borderRadius: R.rlg, background: C.surface, padding: 20 }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: 18, color: C.ink }}>{app?.brandName ?? user.name ?? "Your brand"}</p>
          <p style={{ margin: "6px 0 0", fontSize: 14, color: C.ink3 }}>{app?.website ?? "No website set"}</p>
        </div>
      </section>

      <section style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link href={`/brand/${user.id}`} style={{ display: "inline-flex", alignItems: "center", minHeight: 46, padding: "0 22px", borderRadius: R.rmd, background: C.accentCta, color: C.accentInk, fontWeight: 650, fontSize: 15, textDecoration: "none" }}>
          View public profile
        </Link>
        {process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true" && (
          <Link href="/brand/dashboard" style={{ display: "inline-flex", alignItems: "center", minHeight: 46, padding: "0 22px", borderRadius: R.rmd, border: `1px solid ${C.accent}`, color: C.accent, fontWeight: 650, fontSize: 15, textDecoration: "none" }}>
            Preview analytics dashboard
          </Link>
        )}
        <Link href="/deals" style={{ display: "inline-flex", alignItems: "center", minHeight: 46, padding: "0 22px", borderRadius: R.rmd, border: `1px solid ${C.lineStrong}`, color: C.ink, fontWeight: 650, fontSize: 15, textDecoration: "none" }}>
          Deals
        </Link>
        <Link href="/brand/application" style={{ display: "inline-flex", alignItems: "center", minHeight: 46, padding: "0 22px", borderRadius: R.rmd, border: `1px solid ${C.lineStrong}`, color: C.ink, fontWeight: 650, fontSize: 15, textDecoration: "none" }}>
          Brand application
        </Link>
      </section>
    </main>
  );
}
