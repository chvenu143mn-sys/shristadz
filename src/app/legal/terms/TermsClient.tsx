"use client";

import { useState } from "react";
import { ChevronDown, Shield, Gavel, AlertTriangle } from "lucide-react";

interface Section {
  id: string;
  icon: React.ReactNode;
  heading: string;
  summary: string;
  paragraphs: string[];
}

const SECTIONS: Section[] = [
  {
    id: "acceptable-use",
    icon: <Shield className="h-5 w-5 text-orange-400" />,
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
    icon: <Gavel className="h-5 w-5 text-orange-400" />,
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
    icon: <Shield className="h-5 w-5 text-orange-400" />,
    heading: "Privacy Commitment",
    summary: "Our promise to protect your data.",
    paragraphs: [
      "We collect only what we need to operate Getnayi and never sell your personal information.",
      "Advertisers receive no individually identifiable user data.",
      "Contact privacy@getnayi.com for data export or deletion requests.",
      "Your data is deleted within 30 days of account termination.",
    ],
  },
  {
    id: "termination",
    icon: <AlertTriangle className="h-5 w-5 text-orange-400" />,
    heading: "Termination & Suspension",
    summary: "When accounts may be suspended.",
    paragraphs: [
      "Violations may result in immediate suspension without warning.",
      "Appeals can be submitted to support@getnayi.com.",
      "Data is retained for 30 days after termination for export requests.",
      "Voluntary deactivation preserves account for 30 days.",
    ],
  },
];

function Accordion({ section, isOpen }: { section: Section; isOpen: boolean }) {
  const [localOpen, setLocalOpen] = useState(isOpen);

  return (
    <section className="rounded-xl border border-white/10 bg-white/5">
      <button
        type="button"
        onClick={() => setLocalOpen(!localOpen)}
        aria-expanded={localOpen}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-white/5"
      >
        <div className="flex items-center gap-3">
          {section.icon}
          <div>
            <h2 className="text-sm font-semibold text-white">{section.heading}</h2>
            <p className="mt-0.5 text-xs text-white/40">{section.summary}</p>
          </div>
        </div>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-white/40 transition-transform ${localOpen ? "rotate-180" : ""}`}
        />
      </button>
      {localOpen && (
        <div className="space-y-3 px-5 pb-5 pt-0">
          {section.paragraphs.map((para, idx) => (
            <p key={idx} className="text-sm leading-relaxed text-white/60">
              {para}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

export default function TermsClient() {
  const [openSection] = useState<string>("acceptable-use");

  return (
    <main className="mx-auto w-full max-w-[640px] px-6 pb-16 pt-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">Legal</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Terms of Service</h1>
        <p className="mt-2 text-sm text-white/60">Plain language summaries.</p>
        <p className="mt-2 text-xs text-white/40">Last updated: August 2026</p>
      </div>

      <div className="mt-6 space-y-4">
        {SECTIONS.map((section) => (
          <Accordion key={section.id} section={section} isOpen={openSection === section.id} />
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-white/10 bg-white/5 p-5">
        <h3 className="mb-2 text-sm font-semibold text-white">Version History</h3>
        <div className="space-y-2 text-xs text-white/60">
          <p>
            <strong className="text-white">August 2026:</strong> Current version — Updated copyright process
          </p>
          <p>
            <strong className="text-white">March 2026:</strong> Initial public release
          </p>
          <p>
            <strong className="text-white">January 2026:</strong> Beta testing period
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-5">
        <h3 className="mb-2 text-sm font-semibold text-white">Questions?</h3>
        <p className="text-sm text-white/60">
          Contact{" "}
          <a
            href="mailto:legal@getnayi.com"
            className="font-medium text-orange-400 transition-colors hover:text-orange-300"
          >
            legal@getnayi.com
          </a>{" "}
          within 5 business days.
        </p>
      </div>
    </main>
  );
}
