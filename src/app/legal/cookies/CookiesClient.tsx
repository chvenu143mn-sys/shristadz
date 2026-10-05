"use client";

import { useState } from "react";
import { HelpCircle, Download, Check } from "lucide-react";
import "@/features/legal/legal.css";

type CookieCategory = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  cookies: { name: string; purpose: string; expiration: string; provider: string }[];
};

const INITIAL_CATEGORIES: CookieCategory[] = [
  {
    id: "essential",
    name: "Essential Cookies",
    description: "Required for basic functionality. Cannot be disabled.",
    enabled: true,
    cookies: [
      { name: "session_token", purpose: "Keep you signed in", expiration: "Session", provider: "Getnayi" },
      { name: "csrf_token", purpose: "Protect against CSRF attacks", expiration: "Session", provider: "Getnayi" },
    ],
  },
  {
    id: "analytics",
    name: "Analytics Cookies",
    description: "Help us understand how you use Getnayi to improve our service. Set only after you accept analytics cookies.",
    enabled: false,
    cookies: [
      { name: "ph_*_posthog", purpose: "PostHog device and session identifier", expiration: "1 year", provider: "PostHog" },
      { name: "_clck", purpose: "Clarity browser identifier", expiration: "1 year", provider: "Microsoft Clarity" },
      { name: "_clsk", purpose: "Clarity session identifier", expiration: "24 hours", provider: "Microsoft Clarity" },
    ],
  },
  {
    id: "preferences",
    name: "Preference Cookies",
    description: "Remember your settings and preferences for a better experience.",
    enabled: false,
    cookies: [
      { name: "sound_preference", purpose: "Remember video audio setting", expiration: "1 year", provider: "Getnayi" },
      { name: "feed_tab", purpose: "Remember feed tab selection", expiration: "1 year", provider: "Getnayi" },
    ],
  },
  {
    id: "marketing",
    name: "Marketing Cookies",
    description: "Used to deliver relevant ads and measure campaign effectiveness.",
    enabled: false,
    cookies: [
      { name: "__secure-3p", purpose: "Third-party tracking", expiration: "7 days", provider: "Advertising partners" },
      { name: "ads_prefs", purpose: "Ad personalization", expiration: "90 days", provider: "Advertising partners" },
    ],
  },
];

function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onChange} className={checked ? "lg-toggle on" : "lg-toggle off"} style={disabled ? { opacity: 0.5 } : undefined}>
      <span className="lg-toggleKnob">{checked && <Check size={12} strokeWidth={3} />}</span>
    </button>
  );
}

export default function CookiesClient() {
  const [categories, setCategories] = useState<CookieCategory[]>(INITIAL_CATEGORIES);
  const [saved, setSaved] = useState(false);

  const toggleCategory = (categoryId: string) => {
    if (categoryId === "essential") return;
    setSaved(false);
    setCategories((prev) => prev.map((cat) => (cat.id === categoryId ? { ...cat, enabled: !cat.enabled } : cat)));
  };

  const handleSavePreferences = () => {
    try {
      localStorage.setItem("getnayi:cookie-preferences", JSON.stringify(categories));
    } catch {}
    setSaved(true);
  };

  const exportSettings = () => {
    const blob = new Blob([JSON.stringify(categories, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cookie-preferences.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="lg-shell lg-narrow">
      <p className="lg-eyebrow">Legal</p>
      <h1 className="lg-h1">Cookie Policy</h1>
      <p className="lg-sub">We use cookies to enhance your experience. Manage your preferences below.</p>
      <p className="lg-caption">Last updated: August 2026</p>

      <div className="lg-stack">
        {categories.map((category) => (
          <div key={category.id} className="lg-card">
            <div className="lg-cardHead">
              <div>
                <h2 className="lg-cardTitle">{category.name}</h2>
                {!category.enabled && category.id !== "essential" && <span style={{ fontSize: 12, color: "var(--lg-ink-3)" }}>Disabled</span>}
              </div>
              {category.id !== "essential" ? (
                <Toggle checked={category.enabled} onChange={() => toggleCategory(category.id)} label={`${category.name} cookies`} />
              ) : (
                <Toggle checked disabled onChange={() => {}} label={`${category.name} cookies`} />
              )}
            </div>
            <p className="lg-cardDesc">{category.description}</p>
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

      <div className="lg-card" style={{ marginTop: 24, display: "flex", alignItems: "flex-start", gap: 12 }}>
        <HelpCircle size={20} style={{ flex: "none", color: "var(--lg-accent)", marginTop: 2 }} />
        <div>
          <h3 className="lg-cardTitle" style={{ marginBottom: 6 }}>Third-Party Cookies</h3>
          <p className="lg-cardDesc">Our advertising partners may also set cookies when you interact with their ads. These are separate from Getnayi&apos;s cookies and are governed by each partner&apos;s privacy policy. We do not control these cookies.</p>
        </div>
      </div>

      <div className="lg-btnStack">
        <button type="button" onClick={handleSavePreferences} className="lg-btn lg-btn--primary">
          {saved ? "Preferences saved" : "Save Preferences"}
        </button>
        <button type="button" onClick={exportSettings} className="lg-btn lg-btn--secondary">
          <Download size={16} /> Export Settings
        </button>
      </div>

      <div className="lg-card" style={{ marginTop: 32 }}>
        <h3 className="lg-cardTitle" style={{ marginBottom: 12 }}>Frequently Asked Questions</h3>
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
        <h3 className="lg-cardTitle" style={{ marginBottom: 8 }}>Questions?</h3>
        <p className="lg-cardDesc">
          Contact <a href="mailto:privacy@getnayi.com" className="lg-link">privacy@getnayi.com</a> for cookie-related inquiries.
        </p>
      </div>
    </main>
  );
}
