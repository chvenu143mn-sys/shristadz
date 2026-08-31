import type { Metadata } from "next";
import GuidelinesClient from "./GuidelinesClient";
import { UniversalBack } from "@/features/legal/UniversalBack";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Community Guidelines",
  description: "Getnayi Community Guidelines - How we keep the community authentic and safe",
};

export default function GuidelinesPage() {
  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/legal" />
          <span className="stc-topbar-title">Community Guidelines</span>
        </div>
      </header>
      <div className="stc-shell">
        <GuidelinesClient />
      </div>
    </div>
  );
}
