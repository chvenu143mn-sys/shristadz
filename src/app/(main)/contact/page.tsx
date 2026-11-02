import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Getnayi team  -  support, business, and privacy requests.",
  alternates: { canonical: "/contact" },
};

const CHANNELS: { label: string; email: string; note: string }[] = [
  { label: "Support", email: "support@getnayi.com", note: "Account help, bugs, playback issues." },
  { label: "Business", email: "business@getnayi.com", note: "Brand partnerships and creator programs." },
  { label: "Privacy", email: "privacy@getnayi.com", note: "Data export and erasure requests." },
];

export default function ContactPage() {
  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/" aria-label="Back" className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">Contact</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <h1 className="stc-h1">Contact us</h1>
          <p className="stc-lead">
            Real humans, usually within two working days. Whether you need help with your account, want to report a video, have a brand partnership proposal, or
            need to exercise your data rights, reach out through the right channel below and we will get back to you.
          </p>
          <div className="stc-stack">
            {CHANNELS.map((c) => (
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
          <p className="stc-footnote">
            For content moderation concerns, include the video link and a short description of the issue. For data export or erasure requests under applicable
            privacy law, email us from the address associated with your account so we can verify your identity quickly.
          </p>
        </div>
      </div>
    </div>
  );
}
