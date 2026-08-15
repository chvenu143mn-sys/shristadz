import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { listPublishedLegalDocuments } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Legal & Policies",
  description:
    "Getnayi terms of service, privacy policy, community guidelines, and other legal documents.",
};

const AUDIENCE_LABELS: Record<string, string> = {
  ALL_USERS: "Everyone",
  USER: "Users",
  CREATOR: "Creators",
  INFLUENCER: "Influencers",
  BRAND: "Brands",
  SELLER: "Sellers",
  AFFILIATE: "Affiliates",
};

export default async function LegalIndexPage() {
  const supabase = await createClient();
  const documents = await listPublishedLegalDocuments(supabase);

  return (
    <main className="min-h-[100dvh]">
      <header className="sticky top-0 z-header border-b border-line bg-bg">
        <div className="px-4 pb-4 pt-6" style={{ paddingTop: "calc(env(safe-area-inset-top) + 24px)" }}>
          <h1 className="text-title font-bold tracking-tight">Legal &amp; Policies</h1>
          <p className="mt-1 text-body text-ink-2">
            The documents that govern your use of Getnayi.
          </p>
        </div>
      </header>

      <div className="pb-12">
        {documents.length === 0 ? (
          <p className="px-4 pt-8 text-body text-ink-3">
            No legal documents are available right now.
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line bg-surface">
            {documents.map((doc) => (
              <li key={doc.id}>
                <Link
                  href={`/legal/${doc.slug}`}
                  className="flex w-full items-center gap-4 px-4 py-4 text-left transition-colors duration-state ease-calm hover:bg-surface active:bg-surface-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium text-ink">{doc.title}</p>
                    <p className="mt-0.5 text-caption text-ink-3">
                      {AUDIENCE_LABELS[doc.audience] ?? "Everyone"} · v{doc.latestVersion.replace("v", "")}
                    </p>
                  </div>
                  <ChevronRightGlyph />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

function ChevronRightGlyph() {
  return (
    <span aria-hidden className="text-ink-3">
      ›
    </span>
  );
}
