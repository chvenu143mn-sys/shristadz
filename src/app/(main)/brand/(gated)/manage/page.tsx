import { noindexMetadata } from "@/lib/seo";

import Link from "next/link";
import { Globe, ArrowUpRight, BadgeCheck, Building2, FileText } from "lucide-react";
import { requireAuthOrRedirect } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { brandState, getAccountPaths } from "@/lib/account-paths";
import "@/features/brand/brand.css";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Manage brand profile");

export default async function BrandManagePage() {
  // Gate + BRAND check + features flag live in the (gated) layout.
  const user = await requireAuthOrRedirect();
  const supabase = await createClient();
  const paths = await getAccountPaths(user.id);
  const { data } = await supabase.rpc("get_my_brand_application");
  const app = Array.isArray(data) && data[0] ? data[0] : null;
  const row = brandState(paths.role, paths.brandApplication, paths.brandProfileComplete);

  const brandName = app?.brandName ?? user.name ?? "Your brand";
  const initial = (brandName as string).trim().charAt(0).toUpperCase() || "B";
  const profileComplete = Boolean(paths.brandProfileComplete);

  return (
    <main className="br-root br-root--wide">
      <header className="bm-head">
        <div>
          <h1 className="bm-title">Manage your brand</h1>
          <p className="bm-handle">@{user.username}</p>
        </div>
        <span className={`bm-pill ${profileComplete ? "is-on" : ""}`}>
          {profileComplete ? (
            <BadgeCheck size={14} strokeWidth={2} aria-hidden />
          ) : (
            <FileText size={14} strokeWidth={2} aria-hidden />
          )}
          {profileComplete ? "Profile complete" : "Profile incomplete"}
        </span>
      </header>

      <div className="bm-body">
        <section className="bm-card">
          <span className="bm-mark" aria-hidden>
            {initial}
          </span>
          <div className="bm-id">
            <p className="bm-name">
              {brandName}
              {row.label ? <span className="bm-state">{row.label}</span> : null}
            </p>
            {app?.website ? (
              <p className="bm-web">
                <Globe size={13} strokeWidth={2} aria-hidden />
                {app.website}
              </p>
            ) : (
              <p className="bm-web">No website set</p>
            )}
          </div>
        </section>

        <section className="bm-actions">
          <Link href={`/brand/${user.id}`} className="bm-action bm-action--primary">
            <span className="bm-action__label">
              <Building2 size={17} strokeWidth={2} aria-hidden />
              View public profile
            </span>
            <ArrowUpRight size={17} strokeWidth={2} aria-hidden />
          </Link>
          <Link href="/deals" className="bm-action">
            <span className="bm-action__label">
              <FileText size={17} strokeWidth={2} aria-hidden />
              Deals
            </span>
            <ArrowUpRight size={17} strokeWidth={2} aria-hidden />
          </Link>
          <Link href="/brand/application" className="bm-action">
            <span className="bm-action__label">
              <FileText size={17} strokeWidth={2} aria-hidden />
              Brand application
            </span>
            <ArrowUpRight size={17} strokeWidth={2} aria-hidden />
          </Link>
        </section>

        {process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true" && (
          <section className="bm-actions">
            <Link href="/brand/dashboard" className="bm-action bm-action--ghost">
              <span className="bm-action__label">
                <Building2 size={17} strokeWidth={2} aria-hidden />
                Preview analytics dashboard
              </span>
              <ArrowUpRight size={17} strokeWidth={2} aria-hidden />
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}
