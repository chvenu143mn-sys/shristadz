"use client";

import { useState } from "react";
import { ChevronDown, Shield, Gavel, AlertTriangle, Mail } from "lucide-react";
import "@/features/legal/legal.css";

interface Section {
  id: string;
  icon: React.ReactNode;
  heading: string;
  summary: string;
  paragraphs: string[];
}

const SECTIONS: Section[] = [
  {
    id: "accounts-email",
    icon: <Mail size={18} />,
    heading: "Accounts & Email",
    summary: "Why we ask for your email and what we send.",
    paragraphs: [
      "You need a real email address to create an account  -  we verify it during signup so we know the account belongs to a real person.",
      "We email you only for account security: password resets, two-step verification codes, confirmation links, and important notices about your account.",
      "Optional product or update emails are sent only with your consent, and every message includes a way to opt out.",
    ],
  },
  {
    id: "acceptable-use",
    icon: <Shield size={18} />,
    heading: "Acceptable Use Policy",
    summary: "What you can and cannot do on Getnayi.",
    paragraphs: [
      "Getnayi provides a platform for sharing short-form product videos and discovering items through authentic creator content.",
      "By using our service, you agree to use it responsibly and lawfully.",
      "You promise not to upload harmful code, impersonate others, harass anyone, or use bots to access our service.",
      "Only post content you created or have rights to share.",
    ],
  },
  {
    id: "ip-rights",
    icon: <Gavel size={18} />,
    heading: "IP Rights & Copyright",
    summary: "How intellectual property is protected.",
    paragraphs: [
      "We respect intellectual property rights. Our platform operates under DMCA.",
      "You retain ownership of content you upload but grant us a license to host it.",
      "Report copyright violations to copyright@getnayi.com with details.",
      "Repeat infringers may face account termination.",
    ],
  },
  {
    id: "privacy-commitment",
    icon: <Shield size={18} />,
    heading: "Privacy Commitment",
    summary: "Our promise to protect your data.",
    paragraphs: [
      "We collect only what we need to operate Getnayi and never sell your personal information.",
      "Advertisers receive no individually identifiable user data.",
      "You can export your data and delete your account yourself from Settings → Account.",
      "Account deletion has a 30-day grace window: your profile and content are hidden immediately, and are permanently removed when the window closes. Some records  -  security, legal and financial  -  are retained where retention is required by law, and no longer identify you personally.",
    ],
  },
  {
    id: "termination",
    icon: <AlertTriangle size={18} />,
    heading: "Termination & Suspension",
    summary: "When accounts may be suspended.",
    paragraphs: [
      "Violations may result in immediate suspension without warning.",
      "Appeals can be submitted to support@getnayi.com.",
      "After you request deletion, your account stays restorable for 30 days, then is permanently deleted.",
      "You can deactivate your account temporarily and come back anytime  -  nothing is deleted while deactivated.",
    ],
  },
];

function Accordion({ section, isOpen }: { section: Section; isOpen: boolean }) {
  const [localOpen, setLocalOpen] = useState(isOpen);
  return (
    <section className="lg-accordion">
      <button type="button" onClick={() => setLocalOpen(!localOpen)} aria-expanded={localOpen} className="lg-accordionBtn">
        <span className="lg-meta">
          <span className="lg-metaIcon">{section.icon}</span>
          <span className="lg-metaText">
            <span className="lg-metaTitle">{section.heading}</span>
            <span className="lg-metaSummary">{section.summary}</span>
          </span>
        </span>
        <ChevronDown className={localOpen ? "lg-accordionIcon open" : "lg-accordionIcon"} size={20} />
      </button>
      {localOpen && (
        <div className="lg-accordionBody">
          {section.paragraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>
      )}
    </section>
  );
}

export default function TermsClient() {
  const [openSection] = useState<string>("acceptable-use");
  return (
    <main className="lg-shell lg-narrow">
      <h1 className="lg-h1">Terms of Service</h1>
      <p className="lg-sub">Plain language summaries.</p>
      <p className="lg-caption">Last updated: August 2026</p>

      <div className="lg-stack">
        {SECTIONS.map((section) => (
          <Accordion key={section.id} section={section} isOpen={openSection === section.id} />
        ))}
      </div>

      <div className="lg-card" style={{ marginTop: 32 }}>
        <h3 className="lg-cardTitle" style={{ marginBottom: 12 }}>Version History</h3>
        <div className="lg-versionRow">
          <p><strong>August 2026:</strong> Current version  -  Updated copyright process</p>
          <p><strong>March 2026:</strong> Initial public release</p>
          <p><strong>January 2026:</strong> Beta testing period</p>
        </div>
      </div>

      <div className="lg-card" style={{ marginTop: 24 }}>
        <h3 className="lg-cardTitle" style={{ marginBottom: 8 }}>Questions?</h3>
        <p className="lg-cardDesc">
          Contact <a href="mailto:legal@getnayi.com" className="lg-link">legal@getnayi.com</a> within 5 business days.
        </p>
      </div>
    </main>
  );
}
