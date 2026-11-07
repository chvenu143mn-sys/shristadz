import type { Metadata } from "next";
import GuidelinesClient from "./GuidelinesClient";
import { UniversalBack } from "@/features/legal/UniversalBack";
import { getCmsPageMeta } from "@/lib/page-meta";
import "@/features/static/static.css";

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getCmsPageMeta("legal/guidelines");
  return {
    title: cms.title ?? "Community Guidelines",
    description:
      cms.description ?? "Getnayi Community Guidelines - How we keep the community authentic and safe",
  };
}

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
