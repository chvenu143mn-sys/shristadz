"use client";

import Link from "next/link";
import { Download, Check } from "lucide-react";
import { useConsent } from "@/providers/consent-context";
import { useContent } from "@/lib/use-content";
import "@/features/legal/legal.css";

type CookiesClientProps = {
  policyVersion: string | null;
  policyEffective: string | null;
};

type CookieCategory = {
  id: string;
  name: string;
  description: string;
  locked: boolean;
  purpose: "ANALYTICS" | "OPTIONAL_TRACKING" | null;
  cookies: { name: string; purpose: string; expiration: string; provider: string }[];
};

const CATEGORIES: CookieCategory[] = [
  {
    id: "essential",
    name: "Strictly necessary",
    description: "Required for the app to work. Always on.",
    locked: true,
    purpose: null,
    cookies: [
      { name: "sb-*-auth-token", purpose: "Keeps you signed in", expiration: "Session", provider: "Getnayi" },
      { name: "turnstile_*", purpose: "Spam verification during login", expiration: "Session", provider: "Cloudflare" },
    ],
  },
  {
    id: "analytics",
    name: "Analytics",
    description: "Usage statistics that show what needs improving. Set only after you allow analytics.",
    locked: false,
    purpose: "ANALYTICS",
    cookies: [
      { name: "ph_*_posthog", purpose: "PostHog device and session identifier", expiration: "1 year", provider: "PostHog" },
      { name: "_clck", purpose: "Clarity browser identifier", expiration: "1 year", provider: "Microsoft Clarity" },
    ],
  },
  {
    id: "replay",
    name: "Session replay",
    description: "Records anonymized screen interactions (clicks and scrolling) to help us find and fix bugs. Set only after you allow session replay. Requires Analytics.",
    locked: false,
    purpose: "OPTIONAL_TRACKING",
    cookies: [
      { name: "_clsk", purpose: "Clarity session identifier", expiration: "24 hours", provider: "Microsoft Clarity" },
      { name: "ph_*_posthog (replay)", purpose: "PostHog session recording (requires Analytics)", expiration: "1 year", provider: "PostHog" },
    ],
  },
  {
    id: "local",
    name: "Local storage (consent)",
    description: "Stored in your browser only  -  never sent to a third party.",
    locked: true,
    purpose: null,
    cookies: [
      { name: "getnayi-consent:ANALYTICS", purpose: "Whether you allowed analytics", expiration: "Until cleared", provider: "Getnayi" },
      { name: "getnayi-consent:OPTIONAL_TRACKING", purpose: "Whether you allowed session replay", expiration: "Until cleared", provider: "Getnayi" },
    ],
  },
];

// Verified first-party browser storage that is NOT an HTTP cookie. Kept
// separate from cookie categories because it is not sent with requests.
const OTHER_BROWSER_STORAGE: { name: string; kind: string; purpose: string }[] = [
  { name: "getnayi-pwa-installed", kind: "localStorage", purpose: "Remembers that you installed the app" },
  { name: "getnayi-pwa-dismissed-at", kind: "localStorage", purpose: "Stores when you last dismissed the install prompt" },
  { name: "getnayi:ref-code", kind: "localStorage", purpose: "Keeps a referral code you arrived with" },
  { name: "getnayi:search-history", kind: "localStorage", purpose: "Recent searches on your device" },
  { name: "getnayi:build", kind: "localStorage", purpose: "Detects app updates" },
  { name: "getnayi:splash-shown", kind: "sessionStorage", purpose: "Shows the launch screen only once per tab" },
  { name: "getnayi:ob-selections", kind: "sessionStorage", purpose: "Remember your onboarding category selections during a session" },
  { name: "getnayi:profile-complete-dismissed", kind: "sessionStorage", purpose: "Suppresses the profile completion card for the session" },
  { name: "getnayi:selfheal", kind: "sessionStorage", purpose: "App self-heal flag (per session)" },
  { name: "getnayi:app-updated", kind: "sessionStorage", purpose: "Flags the post-update message once per session" },
  { name: "getnayi-mfa-last-sent", kind: "sessionStorage", purpose: "Cooldown tracking for MFA code resend" },
  { name: "getnayi:feed-cache", kind: "sessionStorage", purpose: "Temporary feed cache for instant back-navigation" },
  { name: "getnayi:comment-draft:<videoId>", kind: "sessionStorage", purpose: "Keeps an unsent comment draft" },
  { name: "getnayi:pi:<videoId>:<productId>", kind: "sessionStorage", purpose: "One-shot product impression flags (per session)" },
  { name: "getnayi:pv:<userId>", kind: "sessionStorage", purpose: "One-shot profile visit flag (per session)" },
  { name: "getnayi:wv:<postId>", kind: "sessionStorage", purpose: "One-shot watch flag (per session)" },
];

function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onChange} className={checked ? "lg-toggle on" : "lg-toggle off"} style={disabled ? { opacity: 0.5 } : undefined}>
      <span className="lg-toggleKnob">{checked && <Check size={12} strokeWidth={3} />}</span>
    </button>
  );
}

export default function CookiesClient({ policyVersion, policyEffective }: CookiesClientProps) {
  const { states, setPurpose } = useConsent();

  const isOn = (purpose: "ANALYTICS" | "OPTIONAL_TRACKING") => states[purpose] === "granted";
  const toggle = (purpose: "ANALYTICS" | "OPTIONAL_TRACKING") => {
    if (purpose === "OPTIONAL_TRACKING" && !isOn("ANALYTICS")) return;
    const next = !isOn(purpose);
    setPurpose(purpose, next);
    // Replay requires Analytics: turning Analytics off also turns Replay off.
    if (purpose === "ANALYTICS" && !next && isOn("OPTIONAL_TRACKING")) {
      setPurpose("OPTIONAL_TRACKING", false);
    }
  };
  const isEnabled = (category: CookieCategory) =>
    category.locked ? true : category.purpose ? isOn(category.purpose) : false;
  // Session replay needs Analytics; without it the toggle is inert, so show it
  // disabled rather than silently ignoring the click.
  const isBlockedByDependency = (category: CookieCategory) =>
    category.purpose === "OPTIONAL_TRACKING" && !isOn("ANALYTICS");

  const { entries: t } = useContent({
    "cookiepolicy.title": "Cookie Policy",
    "cookiepolicy.subtitle": "Your choices apply immediately and, when you're signed in, are stored on your account.",
    "cookiepolicy.pending_version_note": "A published Cookie & Tracking Policy version will be shown here when approved.",
    "cookiepolicy.category.essential.name": "Strictly necessary",
    "cookiepolicy.category.essential.desc": "Required for the app to work. Always on.",
    "cookiepolicy.category.analytics.name": "Analytics",
    "cookiepolicy.category.analytics.desc": "Usage statistics that show what needs improving. Set only after you allow analytics.",
    "cookiepolicy.category.replay.name": "Session replay",
    "cookiepolicy.category.replay.desc": "Records anonymized screen interactions (clicks and scrolling) to help us find and fix bugs. Set only after you allow session replay. Requires Analytics.",
    "cookiepolicy.category.local.name": "Local storage (consent)",
    "cookiepolicy.category.local.desc": "Stored in your browser only — never sent to a third party.",
    "cookiepolicy.disabled_tag": "Disabled",
    "cookiepolicy.other_storage.title": "Other browser storage",
    "cookiepolicy.other_storage.intro": "Getnayi also stores certain preferences and application information in your browser, such as recent searches, installation status and consent preferences. These technologies are separate from HTTP cookies. Their use depends on their purpose and applicable privacy requirements.",
    "cookiepolicy.export": "Export Settings",
    "cookiepolicy.faq.title": "Frequently Asked Questions",
    "cookiepolicy.questions.title": "Questions?",
    "cookiepolicy.questions.body": "Contact privacy@getnayi.com for cookie-related inquiries.",
  });

  const categoryName = (category: CookieCategory) =>
    t[`cookiepolicy.category.${category.id}.name`] ?? category.name;
  const categoryDesc = (category: CookieCategory) =>
    t[`cookiepolicy.category.${category.id}.desc`] ?? category.description;

  const exportSettings = () => {
    const data = CATEGORIES.map((category) => ({
      category: categoryName(category),
      enabled: isEnabled(category),
      cookies: category.cookies,
    }));
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cookie-preferences.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="lg-shell lg-narrow">
      <h1 className="lg-h1">{t["cookiepolicy.title"]}</h1>
      <p className="lg-sub">{t["cookiepolicy.subtitle"]}</p>
      {policyVersion ? (
        <p className="lg-caption">
          Cookie &amp; Tracking Policy · Version {policyVersion}
          {policyEffective ? ` · Effective ${policyEffective}` : ""} ·{" "}
          <Link href="/legal/cookie-tracking-policy" className="lg-link">
            Read the full policy
          </Link>
        </p>
      ) : (
        <p className="lg-caption">{t["cookiepolicy.pending_version_note"]}</p>
      )}

      <div className="lg-stack">
        {CATEGORIES.map((category) => (
          <div key={category.id} className="lg-card">
            <div className="lg-cardHead">
              <div>
                <h2 className="lg-cardTitle">{categoryName(category)}</h2>
                {!isEnabled(category) && <span style={{ fontSize: 12, color: "var(--lg-ink-3)" }}>{t["cookiepolicy.disabled_tag"]}</span>}
              </div>
              <Toggle
                checked={isEnabled(category)}
                onChange={() => category.purpose && toggle(category.purpose)}
                disabled={category.locked || isBlockedByDependency(category)}
                label={`${categoryName(category)} cookies`}
              />
            </div>
            <p className="lg-cardDesc">{categoryDesc(category)}</p>
            <div className="lg-tableWrap">
              <table className="lg-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Purpose</th>
                    <th>Expiration</th>
                  </tr>
                </thead>
                <tbody>
                  {category.cookies.map((cookie, idx) => (
                    <tr key={idx}>
                      <td>{cookie.name}</td>
                      <td>{cookie.purpose}</td>
                      <td>{cookie.expiration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      <div className="lg-card" style={{ marginTop: 24 }}>
        <h3 className="lg-cardTitle" style={{ marginBottom: 8 }}>{t["cookiepolicy.other_storage.title"]}</h3>
        <p className="lg-cardDesc" style={{ marginBottom: 12 }}>
          {t["cookiepolicy.other_storage.intro"]}
        </p>
        <div className="lg-tableWrap">
          <table className="lg-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Purpose</th>
              </tr>
            </thead>
            <tbody>
              {OTHER_BROWSER_STORAGE.map((row, idx) => (
                <tr key={idx}>
                  <td>{row.name}</td>
                  <td>{row.kind}</td>
                  <td>{row.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lg-btnStack">
        <button type="button" onClick={exportSettings} className="lg-btn lg-btn--secondary">
          <Download size={16} /> {t["cookiepolicy.export"]}
        </button>
      </div>

      <div className="lg-card" style={{ marginTop: 32 }}>
        <h3 className="lg-cardTitle" style={{ marginBottom: 12 }}>{t["cookiepolicy.faq.title"]}</h3>
        <div className="lg-faq">
          <div className="lg-faqItem">
            <h4 className="lg-faqQ">What are cookies?</h4>
            <p className="lg-faqA">Small text files stored on your device that help websites remember your preferences.</p>
          </div>
          <div className="lg-faqItem">
            <h4 className="lg-faqQ">Can I delete cookies manually?</h4>
            <p className="lg-faqA">Yes, you can delete cookies through your browser settings at any time.</p>
          </div>
          <div className="lg-faqItem">
            <h4 className="lg-faqQ">What happens if I disable analytics cookies?</h4>
            <p className="lg-faqA">We won&apos;t be able to gather statistics about how you use Getnayi, but core functionality will remain unchanged.</p>
          </div>
        </div>
      </div>

      <div className="lg-card" style={{ marginTop: 24 }}>
        <h3 className="lg-cardTitle" style={{ marginBottom: 8 }}>{t["cookiepolicy.questions.title"]}</h3>
        <p className="lg-cardDesc">
          {t["cookiepolicy.questions.body"]}
        </p>
      </div>
    </main>
  );
}
