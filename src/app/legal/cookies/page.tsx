import type { Metadata } from "next";
import CookiesClient from "./CookiesClient";
import { UniversalBack } from "@/features/legal/UniversalBack";
import { getCmsPageMeta } from "@/lib/page-meta";
import { createClient } from "@/lib/supabase/server";
import { getLegalDocumentData } from "@/lib/legal";
import "@/features/static/static.css";

const POLICY_SLUG = "cookie-tracking-policy";

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getCmsPageMeta("legal/cookies");
  return {
    title: cms.title ?? "Cookie Policy",
    description: cms.description ?? "Getnayi Cookie Policy - Manage your cookie preferences",
  };
}

async function loadPolicyVersion(): Promise<{ version: string | null; effective: string | null }> {
  try {
    const supabase = await createClient();
    const doc = await getLegalDocumentData(supabase, POLICY_SLUG);
    if (!doc?.version) return { version: null, effective: null };
    return {
      version: doc.version.version,
      effective: doc.version.effectiveAt
        ? new Date(doc.version.effectiveAt).toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })
        : null,
    };
  } catch {
    return { version: null, effective: null };
  }
}

export default async function CookiesPage() {
  const policy = await loadPolicyVersion();

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/legal" />
          <span className="stc-topbar-title">Cookie Policy</span>
        </div>
      </header>
      <div className="stc-shell">
        <CookiesClient policyVersion={policy.version} policyEffective={policy.effective} />
      </div>
    </div>
  );
}
