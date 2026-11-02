"use client";

import { useState } from "react";
import { ChevronDown, HeartHandshake, BadgeCheck, Scissors, ShieldAlert, Flag } from "lucide-react";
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
    id: "authenticity",
    icon: <BadgeCheck size={18} />,
    heading: "Be Authentic",
    summary: "Real reviews, real products, real experiences.",
    paragraphs: [
      "Getnayi exists so people can trust what they see. Share honest opinions about products you actually use.",
      "Disclose gifted items, sponsorships, and affiliate relationships clearly in your videos.",
      "Never post fake reviews, staged reactions, or paid endorsements disguised as genuine recommendations.",
      "Do not edit your videos in ways that misrepresent how a product looks, works, or performs.",
    ],
  },
  {
    id: "respect",
    icon: <HeartHandshake size={18} />,
    heading: "Be Respectful",
    summary: "Treat people the way you want to be treated.",
    paragraphs: [
      "No harassment, hate speech, targeted abuse, or personal attacks toward anyone in videos or comments.",
      "Do not share private information about others, including addresses, phone numbers, or financial details.",
      "Critique products freely, but attack ideas, not people.",
      "Report harassment instead of engaging with it  -  reports are reviewed by our moderation team.",
    ],
  },
  {
    id: "content-safety",
    icon: <ShieldAlert size={18} />,
    heading: "Keep Content Safe",
    summary: "What never belongs on Getnayi.",
    paragraphs: [
      "No violent, graphic, or sexually explicit content. No dangerous stunts or challenges.",
      "Do not promote counterfeit goods, recalled products, or items banned from sale in India.",
      "Health and skincare claims must be reasonable and not presented as medical advice.",
      "Content involving minors must follow all applicable laws and never commercialize children.",
    ],
  },
  {
    id: "intellectual-property",
    icon: <Scissors size={18} />,
    heading: "Respect Original Work",
    summary: "Only post what you have the right to share.",
    paragraphs: [
      "Upload only videos you created or have explicit permission to share.",
      "Do not repost other creators' content without credit and permission.",
      "Use licensed or original music and assets in your videos.",
      "Report copyright violations to copyright@getnayi.com.",
    ],
  },
  {
    id: "reporting",
    icon: <Flag size={18} />,
    heading: "Report & Enforce",
    summary: "How violations are handled.",
    paragraphs: [
      "Use the report button on any video or comment that violates these guidelines.",
      "Our team reviews reports and may remove content or suspend accounts for violations.",
      "Serious or repeat violations result in permanent account termination.",
      "Appeals can be submitted to support@getnayi.com within 30 days of enforcement.",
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

export default function GuidelinesClient() {
  const [openSection] = useState<string>("authenticity");
  return (
    <main className="lg-shell lg-narrow">
      <p className="lg-eyebrow">Legal</p>
      <h1 className="lg-h1">Community Guidelines</h1>
      <p className="lg-sub">How we keep Getnayi authentic, respectful, and safe.</p>
      <p className="lg-caption">Last updated: August 2026</p>

      <div className="lg-stack">
        {SECTIONS.map((section) => (
          <Accordion key={section.id} section={section} isOpen={openSection === section.id} />
        ))}
      </div>

      <div className="lg-card" style={{ marginTop: 32 }}>
        <h3 className="lg-cardTitle" style={{ marginBottom: 8 }}>Questions?</h3>
        <p className="lg-cardDesc">
          Contact <a href="mailto:support@getnayi.com" className="lg-link">support@getnayi.com</a> and our team will respond within 5 business days.
        </p>
      </div>
    </main>
  );
}
