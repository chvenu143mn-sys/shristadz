import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, FileText } from "lucide-react";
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

  const hasDocuments = documents.length + staticPolicies.length > 0;

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/" />
          <span className="stc-topbar-title">Legal &amp; Policies</span>
        </div>
      </header>
      <div className="stc-shell stc-shell--wide">
        <div className="stc-head">
          <h1 className="stc-h1">Legal &amp; Policies</h1>
          <p className="stc-sub">The documents that govern your use of Getnayi.</p>
        </div>
        {hasDocuments ? (
          <div className="stc-grp">
            <div className="stc-grpCard">
              {documents.map((doc) => (
                <Link key={doc.id} href={`/legal/${doc.slug}`} className="stc-row">
                  <div className="stc-rowBody">
                    <p className="stc-rowTitle">{doc.title}</p>
                    <p className="stc-rowDesc">
                      {AUDIENCE_LABELS[doc.audience] ?? "Everyone"} · v{doc.latestVersion.replace("v", "")}
                    </p>
                  </div>
                  <ChevronRight className="stc-chev" aria-hidden />
                </Link>
              ))}
              {staticPolicies.map((policy) => (
                <Link key={policy.slug} href={`/legal/${policy.slug}`} className="stc-row">
                  <div className="stc-rowBody">
                    <p className="stc-rowTitle">{policy.title}</p>
                    <p className="stc-rowDesc">
                      {AUDIENCE_LABELS[policy.audience] ?? "Everyone"} · {policy.note}
                    </p>
                  </div>
                  <ChevronRight className="stc-chev" aria-hidden />
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="stc-empty">
            <FileText className="stc-emptyIcon" aria-hidden />
            <p className="stc-emptyTitle">No legal documents are available right now.</p>
          </div>
        )}
        <p className="stc-fine">
          Questions? Contact{" "}
          <a className="stc-link" href="mailto:legal@getnayi.com">
            legal@getnayi.com
          </a>
          .
        </p>
      </div>
    </div>
  );
}
