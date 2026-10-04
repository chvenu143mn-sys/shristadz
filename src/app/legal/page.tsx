import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { listPublishedLegalDocuments } from "@/lib/legal";
import { UniversalBack } from "@/features/legal/UniversalBack";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Legal & Policies",
  description:
    "Getnayi terms of service, privacy policy, community guidelines, and other legal documents.",
};

const AUDIENCE_LABELS: Record<string, string> = {
  ALL_USERS: "Everyone",
  USER: "Users",
  CREATOR: "Creators",
  INFLUENCER: "Influencers",
  BRAND: "Brands",
  SELLER: "Sellers",
  AFFILIATE: "Affiliates",
};

export default async function LegalIndexPage() {
  const supabase = await createClient();
  const documents = await listPublishedLegalDocuments(supabase);

  return (
    <div className="stc-root" role="main">
      <h1 className="sr-only">Legal &amp; Policies</h1>
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/" />
          <span className="stc-topbar-title">Legal &amp; Policies</span>
        </div>
      </header>
      <div className="stc-shell">
        <div style={{ padding: "16px 0 48px" }}>
          <p className="stc-lead" style={{ marginTop: 8 }}>The documents that govern your use of Getnayi.</p>
          {documents.length === 0 ? (
            <p className="stc-lead" style={{ marginTop: 32 }}>No legal documents are available right now.</p>
          ) : (
            <div style={{ marginTop: 24, borderTop: "1px solid var(--stc-line)", borderBottom: "1px solid var(--stc-line)", background: "var(--stc-surface)" }}>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {documents.map((doc) => (
                  <li key={doc.id} style={{ borderBottom: "1px solid var(--stc-line)" }}>
                    <Link
                      href={`/legal/${doc.slug}`}
                      style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px", textDecoration: "none", color: "var(--stc-ink)" }}
                      className="stc-legalRow"
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: "var(--stc-ink)" }}>{doc.title}</p>
                        <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--stc-ink-3)" }}>
                          {AUDIENCE_LABELS[doc.audience] ?? "Everyone"} · v{doc.latestVersion.replace("v", "")}
                        </p>
                      </div>
                      <span aria-hidden style={{ color: "var(--stc-ink-3)" }}>›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
