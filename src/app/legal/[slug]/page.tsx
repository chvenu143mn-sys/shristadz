import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLegalDocumentData } from "@/lib/legal";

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
    <main className="min-h-[100dvh]">
      <header className="sticky top-0 z-header border-b border-line bg-bg">
        <div className="flex items-center gap-2 px-2 pb-3 pt-3" style={{ paddingTop: "calc(env(safe-area-inset-top) + 12px)" }}>
          <Link
            href="/legal"
            aria-label="All legal documents"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:bg-surface-2"
          >
            ‹
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-title font-bold tracking-tight">
            {doc.document.title}
          </h1>
        </div>
      </header>

      <article className="px-4 pb-16 pt-6">
        <div className="border-b border-line pb-5">
          <p className="text-caption font-medium text-ink-3">
            Version {doc.version.version}
            {effective ? ` · Effective ${effective}` : ""}
          </p>
          {doc.document.description && (
            <p className="mt-2 text-body text-ink-2">{doc.document.description}</p>
          )}
        </div>

        <div className="pt-5 text-body text-ink">
          {doc.version.content.split("\n\n").map((paragraph, i) => (
            <p key={i} className="mb-4">
              {paragraph}
            </p>
          ))}
        </div>

        <p className="mt-8 text-caption text-ink-3">
          Last updated {effective ?? "recently"}. Questions? Contact{" "}
          <a href="mailto:legal@getnayi.com" className="text-ink-2 underline underline-offset-2">
            legal@getnayi.com
          </a>
          .
        </p>
      </article>
    </main>
  );
}
