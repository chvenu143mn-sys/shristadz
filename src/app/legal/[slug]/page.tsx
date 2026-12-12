import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLegalDocumentData } from "@/lib/legal";
import { UniversalBack } from "@/features/legal/UniversalBack";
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

  const paragraphs = doc.version.content.split("\n\n");

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <UniversalBack fallback="/legal" />
          <span className="stc-topbar-title">{doc.document.title}</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-doc">
          <div className="stc-head">
            <h1 className="stc-h1">{doc.document.title}</h1>
            {doc.document.description && <p className="stc-sub">{doc.document.description}</p>}
            <div className="stc-docMeta">
              <span className="stc-badge stc-badge--mute">Version {doc.version.version}</span>
              {effective && <span className="stc-badge stc-badge--mute">Effective {effective}</span>}
            </div>
          </div>

          {paragraphs.map((paragraph, i) => (
            <p key={i} className={i === 0 ? "stc-docP stc-docP--lead" : "stc-docP"}>
              {paragraph}
            </p>
          ))}

          <p className="stc-docFoot">
            Last updated {effective ?? "recently"}. Questions? Contact{" "}
            <a className="stc-link" href="mailto:legal@getnayi.com">
              legal@getnayi.com
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
