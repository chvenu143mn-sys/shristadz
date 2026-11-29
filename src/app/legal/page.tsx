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

// Static policy routes that are not rows in `legal_documents`. The grievance
// policy is a statutory publication (IT Rules, 2021) served from the app, so it
// has to be reachable from this index even though no CMS document backs it.
const STATIC_POLICIES = [
  { slug: "grievance-policy", title: "Grievance Policy", audience: "ALL_USERS", note: "Statutory" },
] as const;

export default async function LegalIndexPage() {
  const supabase = await createClient();
  const documents = await listPublishedLegalDocuments(supabase);

  const staticPolicies = STATIC_POLICIES.filter(
    (policy) => !documents.some((doc) => doc.slug === policy.slug)
  );

  return (
    <div className="stc-root">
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
                {staticPolicies.map((policy) => (
                  <li key={policy.slug} style={{ borderBottom: "1px solid var(--stc-line)" }}>
                    <Link
                      href={`/legal/${policy.slug}`}
                      style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px", textDecoration: "none", color: "var(--stc-ink)" }}
                      className="stc-legalRow"
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: "var(--stc-ink)" }}>{policy.title}</p>
                        <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--stc-ink-3)" }}>
                          {AUDIENCE_LABELS[policy.audience] ?? "Everyone"} · {policy.note}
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
