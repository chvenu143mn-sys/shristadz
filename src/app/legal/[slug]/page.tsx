import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getLegalDocumentData } from "@/lib/legal";
import "@/features/static/static.css";

export const revalidate = 300;

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;

type Props = { params: Promise<{ slug: string }> };

async function loadLegalDocument(slug: string) {
  const supabase = await createClient();
  return getLegalDocumentData(supabase, slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!SLUG_PATTERN.test(slug)) return {};
  const doc = await loadLegalDocument(slug);
  if (!doc?.document) return {};
  return {
    title: doc.document.title,
    description: doc.document.description ?? undefined,
  };
}

export default async function LegalDocumentPage({ params }: Props) {
  const { slug } = await params;
  if (!SLUG_PATTERN.test(slug)) notFound();

  const doc = await loadLegalDocument(slug);
  if (!doc?.document || !doc.version) notFound();

  const effective = doc.version.effectiveAt
    ? new Date(doc.version.effectiveAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/legal" aria-label="Back" className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">{doc.document.title}</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad" style={{ paddingBottom: 64 }}>
          <div style={{ borderBottom: "1px solid var(--stc-line)", paddingBottom: 20 }}>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 500, color: "var(--stc-ink-3)" }}>
              Version {doc.version.version}
              {effective ? ` · Effective ${effective}` : ""}
            </p>
            {doc.document.description && (
              <p className="stc-lead" style={{ marginTop: 8 }}>{doc.document.description}</p>
            )}
          </div>

          <div style={{ paddingTop: 20 }}>
            {doc.version.content.split("\n\n").map((paragraph, i) => (
              <p key={i} className="stc-prose" style={{ marginBottom: 16 }}>
                {paragraph}
              </p>
            ))}
          </div>

          <p style={{ marginTop: 32, fontSize: 12, color: "var(--stc-ink-3)" }}>
            Last updated {effective ?? "recently"}. Questions? Contact{" "}
            <a href="mailto:legal@getnayi.com" style={{ color: "var(--stc-ink-2)", textDecoration: "underline", textUnderlineOffset: 2 }}>
              legal@getnayi.com
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
