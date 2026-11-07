import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getContent } from "@/lib/content";
import { getCmsPageMeta } from "@/lib/page-meta";
import "@/features/static/static.css";

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getCmsPageMeta("privacy");
  return {
    title: cms.title ?? "Privacy policy",
    description:
      cms.description ?? "How Getnayi collects, uses, and protects your data - written in plain language.",
    alternates: { canonical: "/privacy" },
  };
}

const FALLBACK_SECTIONS: { heading: string; paragraphs: string[] }[] = [
  {
    heading: "What we collect",
    paragraphs: [
      "Account basics: your email, display name, username, and profile photo if you add one.",
      "Why we ask for your email: we verify it at signup and use it for account security  -  password resets, two-step verification codes, and important notices about your account.",
      "Your content: videos you upload, product links you attach, likes, comments, and follows.",
      "Usage data: page views, video playback events, and crash diagnostics so we can fix problems.",
    ],
  },
  {
    heading: "How we use it",
    paragraphs: [
      "To run the service: show your feed, attribute your uploads, and personalize what you see.",
      "To keep Getnayi safe: rate limiting, abuse detection, and moderation of reported content.",
      "To protect your account: security emails such as password changes, verification links, and sign-in codes.",
      "We never sell your personal data.",
    ],
  },
  {
    heading: "Payments",
    paragraphs: [
      "Phase 1 has no in-app checkout. Product links take you to external stores, and any purchase you make there is governed by that store's policies. Payment details never touch our servers.",
    ],
  },
  {
    heading: "Your choices",
    paragraphs: [
      "Delete your account anytime from Settings → Account, or request an export or erasure by emailing privacy@getnayi.com.",
      "Deletion has a 30-day grace window: your profile and content are hidden immediately and permanently removed when the window closes. You can cancel anytime during the window.",
      "Where the law requires it  -  for security, legal or financial record-keeping  -  limited records are retained under our retention policy. They no longer identify you personally.",
      "Cookie choices: essential session cookies keep you signed in; analytics cookies are optional.",
    ],
  },
];

export default async function PrivacyPage() {
  const sections = await Promise.all(
    FALLBACK_SECTIONS.map(async (sb, i) => {
      const heading = await getContent(`privacy.section.${i + 1}.heading`, sb.heading);
      const paragraphs = await Promise.all(
        sb.paragraphs.map((p, j) => getContent(`privacy.section.${i + 1}.para.${j + 1}`, p))
      );
      return { heading, paragraphs };
    })
  );
  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/" aria-label="Back" className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">Privacy</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <p className="stc-caption" style={{ marginTop: 16 }}>
            <Link href="/legal/cookies" style={{ color: "var(--stc-accent)", fontWeight: 600 }}>
              Manage your cookie &amp; tracking preferences
            </Link>
          </p>
          <p className="stc-caption" style={{ marginTop: 4 }}>
            <Link href="/settings/legal/consent" style={{ color: "var(--stc-accent)", fontWeight: 600 }}>
              Privacy &amp; consent settings (signed in)
            </Link>
          </p>
          <h1 className="stc-h1">Privacy policy</h1>
          <p className="stc-lead">Plain language, no dark patterns. Last updated August 2026.</p>
          <div className="stc-stack">
            {sections.map((s) => (
              <section key={s.heading} className="stc-card">
                <div className="stc-cardPad">
                  <h2 className="stc-cardTitle">{s.heading}</h2>
                  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
                    {s.paragraphs.map((p) => (
                      <p key={p.slice(0, 24)} className="stc-prose">
                        {p}
                      </p>
                    ))}
                  </div>
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
