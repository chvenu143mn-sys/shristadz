import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Mail, Globe } from "lucide-react";
import { BackAnchor } from "@/components/navigation/BackAnchor";
import { getContentEntries } from "@/lib/content";
import { getCmsPageMeta } from "@/lib/page-meta";
import "@/features/settings/settings.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getCmsPageMeta("help");
  const title = cms.title ?? "Help Center - Product Support";
  const description =
    cms.description ??
    "Find answers to Getnayi questions - uploading videos, two-factor auth, account email changes, product linking, and more. Get help with your Getnayi account and product discovery.";
  return {
    title,
    description,
    keywords: [
      "product support",
      "FAQ",
      "upload video",
      "two-factor auth",
      "account help",
      "product linking",
      "Getnayi support",
    ],
    alternates: { canonical: "/help" },
    openGraph: {
      title: `${title} | Getnayi`,
      description,
      type: "website",
      siteName: "Getnayi",
    },
  };
}

const FALLBACK_FAQ_ITEMS = [
  {
    q: "What is Getnayi?",
    a: "Getnayi is India's video-first social commerce platform: creators publish short product reviews and demos, so you see real products before you buy.",
  },
  {
    q: "How do I upload a video?",
    a: "Tap the upload button (camera icon) at the bottom of your screen, or go to getnayi.com/upload. You can record, select from your gallery, or paste a link.",
  },
  {
    q: "How do I set up two-factor authentication?",
    a: "Go to Settings → Security and toggle on 'Two-factor authentication'. Add the secret to your authenticator app (Google Authenticator, 1Password, Authy), then enter the 6-digit code.",
  },
  {
    q: "Can I change the email on my account?",
    a: "Yes - go to Settings → Account. If you signed up with email+password, you can update it there. A confirmation will be sent to the new address.",
  },
  {
    q: "What happens when I delete my account?",
    a: "Your account enters a 30-day grace window. You can cancel anytime during that period and everything is restored. After 30 days, everything is permanently deleted.",
  },
  {
    q: "How does product linking work?",
    a: "Every video can tag products shown in it. Tap the product icon on a product tag to open the store. Disclosures (Bought it myself / Affiliate / Paid partnership) appear on each tag.",
  },
  {
    q: "My video isn't showing up. Why?",
    a: "New videos go through review - usually under 2 hours. If yours disappeared, it may have been removed for violating our Community Guidelines.",
  },
];

export default async function HelpPage() {
  // ONE CMS round-trip for the whole page. The previous version awaited eight
  // separate getContent() calls (each with its own 3s deadline), so a degraded
  // DB added ~24s of serial latency to the page people open when things break.
  const STATIC_KEYS = [
    "ui.back_label",
    "help.title",
    "help.faq_heading",
    "help.contact_heading",
    "help.email_support_title",
    "help.email_support_sub",
    "help.guidelines_title",
    "help.guidelines_sub",
  ];
  const FAQ_KEYS = FALLBACK_FAQ_ITEMS.flatMap((_, i) => [
    `help.faq.${i + 1}.q`,
    `help.faq.${i + 1}.a`,
  ]);
  const entries = await getContentEntries([...STATIC_KEYS, ...FAQ_KEYS]);
  const c = (key: string, fallback: string) => entries[key] ?? fallback;

  const backLabel = c("ui.back_label", "Back");
  const title = c("help.title", "Help center");
  const faqHeading = c("help.faq_heading", "Popular questions");
  const contactHeading = c("help.contact_heading", "Contact us");
  const emailTitle = c("help.email_support_title", "Email support");
  const emailSub = c("help.email_support_sub", "support@getnayi.com - response within 24h");
  const guidelinesTitle = c("help.guidelines_title", "Community Guidelines");
  const guidelinesSub = c("help.guidelines_sub", "Learn what's allowed on Getnayi");
  const faq = FALLBACK_FAQ_ITEMS.map((item, i) => ({
    q: c(`help.faq.${i + 1}.q`, item.q),
    a: c(`help.faq.${i + 1}.a`, item.a),
  }));

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <BackAnchor href="/settings" label={backLabel} className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={22} strokeWidth={2} />
          </BackAnchor>
          <h1 className="st-topbar-title">{title}</h1>
        </div>
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">{faqHeading}</h2>
          <div className="st-faq">
            {faq.map((item, i) => (
              <details key={i} className="st-faqItem">
                <summary className="st-faqQ">
                  <span>{item.q}</span>
                </summary>
                <p className="st-faqA">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">{contactHeading}</h2>
          <div className="st-card" style={{ padding: 16 }}>
            <div className="flex flex-col gap-3">
              <a href="mailto:support@getnayi.com" className="st-row st-row--btn">
                <span className="st-row-left">
                  <span className="st-icon-circle">
                    <Mail size={18} />
                  </span>
                  <span className="st-row-body">
                    <span className="st-row-title">{emailTitle}</span>
                    <span className="st-row-sub">{emailSub}</span>
                  </span>
                </span>
              </a>
              <Link href="/legal/terms" className="st-row st-row--btn">
                <span className="st-row-left">
                  <span className="st-icon-circle">
                    <Globe size={18} />
                  </span>
                  <span className="st-row-body">
                    <span className="st-row-title">{guidelinesTitle}</span>
                    <span className="st-row-sub">{guidelinesSub}</span>
                  </span>
                </span>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
