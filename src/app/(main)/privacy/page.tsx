import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "How Getnayi collects, uses, and protects your data — written in plain language.",
  alternates: { canonical: "/privacy" },
};

const SECTIONS: { heading: string; paragraphs: string[] }[] = [
  {
    heading: "What we collect",
    paragraphs: [
      "Account basics: your email, display name, username, and profile photo if you add one.",
      "Your content: videos you upload, product links you attach, likes, comments, and follows.",
      "Usage data: page views, video playback events, and crash diagnostics so we can fix problems.",
    ],
  },
  {
    heading: "How we use it",
    paragraphs: [
      "To run the service: show your feed, attribute your uploads, and personalize what you see.",
      "To keep Getnayi safe: rate limiting, abuse detection, and moderation of reported content.",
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
      "Delete your account and uploaded content anytime from Settings, or email privacy@getnayi.com for an export or erasure request.",
      "Cookie choices: essential session cookies keep you signed in; analytics cookies are optional.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[640px] px-6 pb-[env(safe-area-inset-bottom)] pt-[max(env(safe-area-inset-top),24px)]">
      <h1 className="text-title font-semibold text-ink">Privacy policy</h1>
      <p className="mt-3 text-body text-ink-2">
        Plain language, no dark patterns. Last updated August 2026.
      </p>
      <div className="mt-8 flex flex-col gap-4">
        {SECTIONS.map((s) => (
          <section key={s.heading} className="rounded-rmd border border-line bg-surface p-5">
            <h2 className="text-body font-semibold text-ink">{s.heading}</h2>
            <div className="mt-2 flex flex-col gap-2">
              {s.paragraphs.map((p) => (
                <p key={p.slice(0, 24)} className="text-body text-ink-3">
                  {p}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
