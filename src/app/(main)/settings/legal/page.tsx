import Link from "next/link";
import { FileText, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listPublishedLegalDocuments } from "@/lib/legal";

export const dynamic = "force-dynamic";

const AUDIENCE_LABELS: Record<string, string> = {
  ALL_USERS: "Everyone",
  USER: "Users",
  CREATOR: "Creators",
  INFLUENCER: "Influencers",
  BRAND: "Brands",
  SELLER: "Sellers",
  AFFILIATE: "Affiliates",
};

export default async function SettingsLegalPage() {
  const supabase = await createClient();
  const documents = await listPublishedLegalDocuments(supabase);

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-header border-b border-line bg-bg"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex items-center gap-1 px-2 pb-3 pt-3">
          <Link
            href="/settings"
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:bg-surface-2"
          >
            <ChevronRight size={22} strokeWidth={2} className="rotate-180" />
          </Link>
          <h1 className="text-title font-bold tracking-tight">Legal &amp; Policies</h1>
        </div>
      </header>

      <div className="pb-8">
        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Current policies</h2>
          {documents.length === 0 ? (
            <p className="px-4 py-3 text-caption text-ink-3">No published policies yet.</p>
          ) : (
            <ul className="divide-y divide-line border-y border-line bg-surface">
              {documents.map((doc) => (
                <li key={doc.id}>
                  <Link
                    href={`/legal/${doc.slug}`}
                    className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors duration-state ease-calm hover:bg-surface active:bg-surface-2"
                  >
                    <FileText size={20} strokeWidth={1.75} className="shrink-0 text-ink-3" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body text-ink">{doc.title}</p>
                      <p className="mt-0.5 text-caption text-ink-3">
                        {AUDIENCE_LABELS[doc.audience] ?? doc.audience}
                        {doc.effectiveAt ? ` · ${doc.effectiveAt}` : ""}
                      </p>
                    </div>
                    <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Data &amp; consent</h2>
          <ul className="divide-y divide-line border-y border-line bg-surface">
            <li>
              <Link
                href="/settings/legal/consent"
                className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors duration-state ease-calm hover:bg-surface active:bg-surface-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-body text-ink">Privacy &amp; consent</p>
                  <p className="mt-0.5 text-caption text-ink-3">Marketing preferences and withdrawn consent</p>
                </div>
                <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              </Link>
            </li>
          </ul>
        </section>

        <p className="px-4 pt-6 text-caption text-ink-3">
          Questions about these policies? Reach us at{" "}
          <Link href="mailto:legal@getnayi.com" className="font-semibold text-ink">
            legal@getnayi.com
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
