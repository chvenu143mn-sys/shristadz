import type { Metadata } from "next";
import TermsClient from "./TermsClient";
import { UniversalBack } from "@/features/legal/UniversalBack";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Terms of Service | Getnayi",
  description:
    "Read Getnayi's Terms of Service. Understand acceptable use, IP rights, privacy commitments, and user agreements for the video product discovery platform.",
  keywords: ["terms of service", "user agreement", "privacy policy", "Getnayi terms", "platform terms"],
  alternates: { canonical: "/legal/terms" },
  openGraph: {
    title: "Terms of Service | Getnayi",
    description: "Getnayi's Terms of Service covering acceptable use, IP rights, and privacy commitments.",
    type: "website",
    siteName: "Getnayi",
  },
};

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
