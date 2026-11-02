import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Security",
  description:
    "Responsible disclosure policy for Getnayi. If you found a security issue, here's how to report it safely.",
  alternates: { canonical: "/security" },
};

const RULES: { title: string; body: string }[] = [
  { title: "What to report", body: "XSS, broken access control, auth flaws, data exposure, injection, and other issues that could compromise user data or platform integrity." },
  { title: "What not to report", body: "Self-XSS, phishing on unrelated sites, denial-of-service, or bugs requiring an already-compromised account." },
  { title: "What we promise", body: "Acknowledge valid reports within 48 hours, keep you updated as we fix, and never pursue legal action against good-faith researchers who follow this policy." },
];

export default function SecurityPage() {
  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/" aria-label="Back" className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">Security</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-rmd bg-accent/10">
              <ShieldCheck size={20} className="text-accent" />
            </span>
            <h1 className="stc-h1">Responsible disclosure</h1>
          </div>
          <p className="stc-lead">
            Getnayi takes the security of our users and platform seriously. If you believe you have found a
            security vulnerability, please report it so we can fix it before it is publicly disclosed.
          </p>

          <div className="stc-prose stc-card">
            <h2 className="stc-cardTitle">How to report</h2>
            <div>
              <p>
                Email{" "}
                <a className="stc-link" href="mailto:security@getnayi.com">
                  security@getnayi.com
                </a>
                . Include the affected URL or endpoint, a description of the issue, steps to reproduce, and any
                proof-of-concept that does not touch other users&apos; real data.
              </p>
              <p>
                We will confirm the report, triage it, and aim to ship a fix before you publish. Please give us
                reasonable time before public disclosure.
              </p>
            </div>
          </div>

          <div className="stc-stack">
            {RULES.map((r) => (
              <section key={r.title} className="stc-card">
                <p className="stc-cardTitle">{r.title}</p>
                <p className="stc-cardBody">{r.body}</p>
              </section>
            ))}
          </div>

          <section className="stc-card">
            <p className="stc-cardTitle">Scope</p>
            <p className="stc-cardBody">
              In scope: getnayi.com and admin.getnayi.com web applications. Out of scope: third-party services
              (Supabase, Vercel, Bunny.net, Upstash)  -  report issues there to the respective vendor.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
