import type { Metadata } from "next";
import CookiesClient from "./CookiesClient";
import { UniversalBack } from "@/features/legal/UniversalBack";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "Getnayi Cookie Policy - Manage your cookie preferences",
};

export default function CookiesPage() {
  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/legal" />
          <span className="stc-topbar-title">Cookie Policy</span>
        </div>
      </header>
      <div className="stc-shell">
        <CookiesClient />
      </div>
    </div>
  );
}
