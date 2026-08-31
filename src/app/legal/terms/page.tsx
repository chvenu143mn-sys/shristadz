import type { Metadata } from "next";
import TermsClient from "./TermsClient";
import { UniversalBack } from "@/features/legal/UniversalBack";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Getnayi Terms of Service - Acceptable Use, IP Rights, Privacy Commitment",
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
