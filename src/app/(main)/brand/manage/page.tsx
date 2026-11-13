import { redirect } from "next/navigation";
import Link from "next/link";
import { Globe, ArrowUpRight, BadgeCheck, Building2, FileText } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { brandState, getAccountPaths } from "@/lib/account-paths";
import { getBrandFeaturesEnabled } from "@/lib/brand-features";
import { colors as C, radius as R } from "@/design-system";

export const dynamic = "force-dynamic";

const cardStyle = {
  background: C.surface,
  border: `1px solid ${C.line}`,
  borderRadius: R.rlg,
};

const actionLink = {
  display: "flex" as const,
  alignItems: "center" as const,
  justifyContent: "space-between" as const,
  gap: 12,
  minHeight: 56,
  padding: "0 18px",
  borderRadius: R.rmd,
  border: `1px solid ${C.line}`,
  background: C.surface,
  color: C.ink,
  fontWeight: 650,
  fontSize: 15,
  textDecoration: "none" as const,
};

export default async function BrandManagePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const paths = await getAccountPaths(user.id);
  if (paths.role !== "BRAND") redirect("/settings");

  const supabase = await createClient();
  if (!(await getBrandFeaturesEnabled(supabase))) redirect("/settings");
  const { data } = await supabase.rpc("get_my_brand_application");
  const app = Array.isArray(data) && data[0] ? data[0] : null;
  const row = brandState(paths.role, paths.brandApplication, paths.brandProfileComplete);

  const brandName = app?.brandName ?? user.name ?? "Your brand";
  const initial = (brandName as string).trim().charAt(0).toUpperCase() || "B";
  const profileComplete = Boolean(paths.brandProfileComplete);

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "20px 20px 56px", color: C.ink }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 30, lineHeight: 1.15, fontWeight: 750, letterSpacing: "-0.025em", margin: "0 0 6px" }}>
            Manage your brand
          </h1>
          <p style={{ fontSize: 14, color: C.ink3, margin: 0 }}>
            @{user.username}
          </p>
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 14px",
            borderRadius: R.full,
            border: `1px solid ${profileComplete ? C.lineStrong : C.line}`,
            background: C.bg,
            fontSize: 13,
            fontWeight: 650,
            color: profileComplete ? C.ink2 : C.ink3,
            whiteSpace: "nowrap",
          }}
        >
          {profileComplete ? <BadgeCheck size={15} strokeWidth={2} aria-hidden /> : <FileText size={15} strokeWidth={2} aria-hidden />}
          {profileComplete ? "Profile complete" : "Profile incomplete"}
        </span>
      </div>

      {/* Brand identity */}
      <section style={{ ...cardStyle, padding: 22, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 56,
              height: 56,
              borderRadius: R.rmd,
              background: C.accentSoft,
              color: C.accent,
              fontSize: 24,
              fontWeight: 750,
              flex: "none",
            }}
            aria-hidden
          >
            {initial}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <p style={{ margin: 0, fontWeight: 750, fontSize: 20, color: C.ink }}>{brandName}</p>
              {row.label && (
                <span style={{ fontSize: 12.5, color: C.ink3 }}>{row.label}</span>
              )}
            </div>
            {app?.website ? (
              <p style={{ margin: "5px 0 0", fontSize: 14, color: C.ink3, display: "flex", alignItems: "center", gap: 6 }}>
                <Globe size={14} strokeWidth={2} aria-hidden />
                {app.website}
              </p>
            ) : (
              <p style={{ margin: "5px 0 0", fontSize: 14, color: C.ink3 }}>No website set</p>
            )}
          </div>
        </div>
      </section>

      {/* Actions */}
      <section style={{ display: "grid", gap: 12, marginBottom: 24 }}>
        <Link href={`/brand/${user.id}`} style={{ ...actionLink, background: C.accentCta, borderColor: C.accentCta, color: C.accentInk }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <Building2 size={18} strokeWidth={2} aria-hidden />
            View public profile
          </span>
          <ArrowUpRight size={18} strokeWidth={2} aria-hidden />
        </Link>
        <Link href="/deals" style={actionLink}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <FileText size={18} strokeWidth={2} aria-hidden />
            Deals
          </span>
          <ArrowUpRight size={18} strokeWidth={2} aria-hidden />
        </Link>
        <Link href="/brand/application" style={actionLink}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <FileText size={18} strokeWidth={2} aria-hidden />
            Brand application
          </span>
          <ArrowUpRight size={18} strokeWidth={2} aria-hidden />
        </Link>
      </section>

      {process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true" && (
        <section style={{ display: "grid", gap: 12 }}>
          <Link href="/brand/dashboard" style={{ ...actionLink, borderColor: C.accent, color: C.accent }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
              <Building2 size={18} strokeWidth={2} aria-hidden />
              Preview analytics dashboard
            </span>
            <ArrowUpRight size={18} strokeWidth={2} aria-hidden />
          </Link>
        </section>
      )}
    </main>
  );
}
