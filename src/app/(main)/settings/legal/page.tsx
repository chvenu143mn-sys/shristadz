import { noindexMetadata } from "@/lib/seo";

import Link from "next/link";
import { FileText, ChevronRight, ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listPublishedLegalDocuments } from "@/lib/legal";
import { BackAnchor } from "@/components/navigation/BackAnchor";
import "@/features/settings/settings.css";

export const dynamic = "force-dynamic";

const AUDIENCE_LABELS: Record<string, string> = {
  ALL_USERS: "Everyone",
  USER: "Users",
  CREATOR: "Creators",
  INFLUENCER: "Influencers",
  BRAND: "Brands",
  SELLER: "Sellers",
  AFFILIATE: "Affiliates",
};

export const metadata = noindexMetadata("Legal & policies");

export default async function SettingsLegalPage() {
  const supabase = await createClient();
  const documents = await listPublishedLegalDocuments(supabase);

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <BackAnchor href="/settings" label="Back" className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={22} strokeWidth={2} />
          </BackAnchor>
          <h1 className="st-topbar-title">Legal &amp; Policies</h1>
        </div>
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">Current policies</h2>
          {documents.length === 0 ? (
            <p className="st-help" style={{ padding: "12px 16px" }}>
              No published policies yet.
            </p>
          ) : (
            <div className="st-list">
              {documents.map((doc) => (
                <Link key={doc.id} href={`/legal/${doc.slug}`} className="st-row">
                  <span className="st-icon-circle">
                    <FileText size={20} strokeWidth={1.75} />
                  </span>
                  <span className="st-row-body">
                    <span className="st-row-title">{doc.title}</span>
                    <span className="st-legalMeta">
                      {AUDIENCE_LABELS[doc.audience] ?? doc.audience} · v
                      {doc.latestVersion.replace("v", "")}
                      {doc.effectiveAt
                        ? ` · ${new Date(doc.effectiveAt).toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })}`
                        : ""}
                    </span>
                  </span>
                  <span className="st-chevron">
                    <ChevronRight size={18} strokeWidth={1.75} />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="st-section">
          <h2 className="st-section-head">Data &amp; consent</h2>
          <div className="st-list">
            <Link href="/settings/legal/consent" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">Privacy &amp; consent</span>
                <span className="st-row-sub">Marketing preferences and withdrawn consent</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
            <Link href="/legal/cookies" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">Cookie Policy &amp; settings</span>
                <span className="st-row-sub">See what cookies are used and change your choices</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">Your rights (India — DPDP Act)</h2>
          <div className="st-list">
            <Link href="/settings/account" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">Download your data</span>
                <span className="st-row-sub">Access — copy of everything on your account</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
            <Link href="/settings/legal/consent" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">Withdraw consent</span>
                <span className="st-row-sub">Turn off analytics and session replay anytime</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
            <Link href="/settings/legal/history" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">Decision history</span>
                <span className="st-row-sub">Every acceptance, notice view, and consent change</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
            <Link href="/settings/account" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">Delete your account</span>
                <span className="st-row-sub">Erasure — permanent after a 30-day grace window</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
            <Link href="/contact" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">Grievance &amp; contact</span>
                <span className="st-row-sub">Report a data concern (privacy@getnayi.com)</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
          </div>
        </section>

        <p className="st-footnote">
          Questions about these policies? Reach us at{" "}
          <Link href="mailto:legal@getnayi.com" className="st-inlineLink">
            legal@getnayi.com
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
