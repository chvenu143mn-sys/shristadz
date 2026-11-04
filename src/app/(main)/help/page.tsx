import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Mail, Globe } from "lucide-react";
import { BackAnchor } from "@/components/navigation/BackAnchor";
import "@/features/settings/settings.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Help Center - Product Support",
  description:
    "Find answers to Getnay questions  -  uploading videos, two-factor auth, account email changes, product linking, and more. Get help with your Getnay account and product discovery.",
  keywords: [
    "product support",
    "FAQ",
    "upload video",
    "two-factor auth",
    "account help",
    "product linking",
    "Getnay support",
  ],
  alternates: { canonical: "/help" },
  openGraph: {
    title: "Help Center - Product Support | Getnayi",
    description:
      "Find answers to questions about uploading videos, account settings, product linking, and more on Getnay.",
    type: "website",
    siteName: "Getnayi",
  },
};

const FAQ_ITEMS = [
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
    a: "Yes  -  go to Settings → Account. If you signed up with email+password, you can update it there. A confirmation will be sent to the new address.",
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
    a: "New videos go through review  -  usually under 2 hours. If yours disappeared, it may have been removed for violating our Community Guidelines.",
  },
];

export default function HelpPage() {
  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <BackAnchor href="/settings" label="Back" className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={22} strokeWidth={2} />
          </BackAnchor>
          <h1 className="st-topbar-title">Help center</h1>
        </div>
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">Popular questions</h2>
          <div className="st-faq">
            {FAQ_ITEMS.map((item, i) => (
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
          <h2 className="st-section-head">Contact us</h2>
          <div className="st-card" style={{ padding: 16 }}>
            <div className="flex flex-col gap-3">
              <a href="mailto:support@getnayi.com" className="st-row st-row--btn">
                <span className="st-row-left">
                  <span className="st-icon-circle">
                    <Mail size={18} />
                  </span>
                  <span className="st-row-body">
                    <span className="st-row-title">Email support</span>
                    <span className="st-row-sub">support@getnayi.com  -  response within 24h</span>
                  </span>
                </span>
              </a>
              <Link href="/legal/terms" className="st-row st-row--btn">
                <span className="st-row-left">
                  <span className="st-icon-circle">
                    <Globe size={18} />
                  </span>
                  <span className="st-row-body">
                    <span className="st-row-title">Community Guidelines</span>
                    <span className="st-row-sub">Learn what&apos;s allowed on Getnayi</span>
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
