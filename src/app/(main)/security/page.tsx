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
        <div className="stc-head">
          <div className="stc-iconBadge">
            <ShieldCheck size={18} />
          </div>
          <h1 className="stc-h1">Responsible disclosure</h1>
          <p className="stc-sub">
            Getnayi takes the security of our users and platform seriously. If you believe you have found a
            security vulnerability, please report it so we can fix it before it is publicly disclosed.
          </p>
        </div>

        <div className="stc-grp">
          <h2 className="stc-grpTitle">How to report</h2>
          <div className="stc-grpCard stc-grpCard--pad">
            <p className="stc-body">
              Email{" "}
              <a className="stc-link" href="mailto:security@getnayi.com">
                security@getnayi.com
              </a>
              . Include the affected URL or endpoint, a description of the issue, steps to reproduce, and any
              proof-of-concept that does not touch other users&apos; real data.
            </p>
            <p className="stc-body">
              We will confirm the report, triage it, and aim to ship a fix before you publish. Please give us
              reasonable time before public disclosure.
            </p>
          </div>
        </div>

        <div className="stc-grp">
          <div className="stc-grpCard">
            {RULES.map((r) => (
              <div key={r.title} className="stc-row">
                <div className="stc-rowBody">
                  <p className="stc-rowTitle">{r.title}</p>
                  <p className="stc-rowDesc">{r.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="stc-grp">
          <h2 className="stc-grpTitle">Scope</h2>
          <div className="stc-grpCard stc-grpCard--pad">
            <p className="stc-body">
              In scope: getnayi.com and admin.getnayi.com web applications. Out of scope: third-party services
              (Supabase, Vercel, Bunny.net, Upstash)  -  report issues there to the respective vendor.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
