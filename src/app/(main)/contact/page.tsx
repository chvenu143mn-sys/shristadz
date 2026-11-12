import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getContent } from "@/lib/content";
import { getCmsPageMeta } from "@/lib/page-meta";
import "@/features/static/static.css";

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getCmsPageMeta("contact");
  return {
    title: cms.title ?? "Contact",
    description:
      cms.description ?? "Get in touch with the Getnayi team - support, business, and privacy requests.",
    alternates: { canonical: "/contact" },
  };
}

const FALLBACK_CHANNELS: { label: string; email: string; note: string }[] = [
  { label: "Support", email: "support@getnayi.com", note: "Account help, bugs, playback issues." },
  { label: "Business", email: "business@getnayi.com", note: "Brand partnerships and creator programs." },
  { label: "Privacy", email: "privacy@getnayi.com", note: "Data export and erasure requests." },
];

export default async function ContactPage() {
  const topbar = await getContent("contact.topbar", "Contact");
  const backLabel = await getContent("ui.back_label", "Back");
  const title = await getContent("contact.title", "Contact us");
  const lead = await getContent(
    "contact.lead",
    "Real humans, usually within two working days. Whether you need help with your account, want to report a video, have a brand partnership proposal, or need to exercise your data rights, reach out through the right channel below and we will get back to you."
  );
  const footnote = await getContent(
    "contact.footnote",
    "For content moderation concerns, include the video link and a short description of the issue. For data export or erasure requests under applicable privacy law, email us from the address associated with your account so we can verify your identity quickly."
  );
  const channels = await Promise.all(
    FALLBACK_CHANNELS.map(async (c, i) => ({
      label: await getContent(`contact.channel.${i + 1}.label`, c.label),
      email: c.email,
      note: await getContent(`contact.channel.${i + 1}.note`, c.note),
    }))
  );

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/" aria-label={backLabel} className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">{topbar}</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <h1 className="stc-h1">{title}</h1>
          <p className="stc-lead">{lead}</p>
          <div className="stc-stack">
            {channels.map((c) => (
              <section key={c.email} className="stc-card">
                <div className="stc-cardPad">
                  <h2 className="stc-cardTitle">{c.label}</h2>
                  <a href={`mailto:${c.email}`} className="stc-email">
                    {c.email}
                  </a>
                  <p className="stc-cardBody">{c.note}</p>
                </div>
              </section>
            ))}
          </div>
          <p className="stc-footnote">{footnote}</p>
        </div>
      </div>
    </div>
  );
}
