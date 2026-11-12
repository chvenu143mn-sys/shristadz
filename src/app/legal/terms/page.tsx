import type { Metadata } from "next";
import TermsClient from "./TermsClient";
import { UniversalBack } from "@/features/legal/UniversalBack";
import { getCmsPageMeta } from "@/lib/page-meta";
import "@/features/static/static.css";

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getCmsPageMeta("legal/terms");
  const title = cms.title ?? "Terms of Service";
  const description =
    cms.description ??
    "Read Getnayi's Terms of Service. Understand acceptable use, IP rights, privacy commitments, and user agreements for the video product discovery platform.";
  return {
    title,
    description,
    keywords: ["terms of service", "user agreement", "privacy policy", "Getnayi terms", "platform terms"],
    alternates: { canonical: "/legal/terms" },
    openGraph: {
      title: `${title} | Getnayi`,
      description: "Getnayi's Terms of Service covering acceptable use, IP rights, and privacy commitments.",
      type: "website",
      siteName: "Getnayi",
    },
  };
}

export default function TermsPage() {
  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/legal" />
          <span className="stc-topbar-title">Terms of Service</span>
        </div>
      </header>
      <div className="stc-shell">
        <TermsClient />
      </div>
    </div>
  );
}
