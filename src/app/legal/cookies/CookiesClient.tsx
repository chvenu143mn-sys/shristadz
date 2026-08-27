"use client";

import { useState } from "react";
import { HelpCircle, Download, Check } from "lucide-react";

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
    description: "Help us understand how you use Getnayi to improve our service.",
    enabled: false,
    cookies: [
      { name: "_ga", purpose: "Google Analytics identifier", expiration: "2 years", provider: "Google" },
      { name: "_gid", purpose: "Google Analytics user distinction", expiration: "24 hours", provider: "Google" },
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

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={
        "relative h-6 w-11 shrink-0 rounded-full transition-colors " +
        (checked ? "bg-orange-500" : "bg-white/15") +
        (disabled ? " cursor-not-allowed opacity-50" : "")
      }
    >
      <span
        className={
          "absolute top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white transition-all " +
          (checked ? "left-[22px]" : "left-0.5")
        }
      >
        {checked && <Check size={12} strokeWidth={3} className="text-orange-500" />}
      </span>
    </button>
  );
}

export default function CookiesClient() {
  const [categories, setCategories] = useState<CookieCategory[]>(INITIAL_CATEGORIES);
  const [saved, setSaved] = useState(false);

  const toggleCategory = (categoryId: string) => {
    if (categoryId === "essential") return;
    setSaved(false);
    setCategories((prev) =>
      prev.map((cat) => (cat.id === categoryId ? { ...cat, enabled: !cat.enabled } : cat))
    );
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
    <main className="mx-auto w-full max-w-[640px] px-6 pb-16 pt-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">Legal</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Cookie Policy</h1>
        <p className="mt-2 text-sm text-white/60">
          We use cookies to enhance your experience. Manage your preferences below.
        </p>
        <p className="mt-2 text-xs text-white/40">Last updated: August 2026</p>
      </div>

      <div className="mt-6 space-y-4">
        {categories.map((category) => (
          <div key={category.id} className="rounded-xl border border-white/10 bg-white/5 p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">{category.name}</h2>
                {!category.enabled && category.id !== "essential" && (
                  <span className="text-xs text-white/40">Disabled</span>
                )}
              </div>
              {category.id !== "essential" ? (
                <Toggle checked={category.enabled} onChange={() => toggleCategory(category.id)} />
              ) : (
                <Toggle checked disabled onChange={() => {}} />
              )}
            </div>
            <p className="text-sm text-white/60">{category.description}</p>

            <div className="mt-4 overflow-hidden rounded-lg border border-white/10">
              <table className="w-full text-left">
                <thead className="bg-white/5">
                  <tr>
                    <th className="px-4 py-2 text-xs font-semibold text-white">Name</th>
                    <th className="px-4 py-2 text-xs font-semibold text-white">Purpose</th>
                    <th className="hidden px-4 py-2 text-xs font-semibold text-white sm:table-cell">Expiration</th>
                  </tr>
                </thead>
                <tbody>
                  {category.cookies.map((cookie, idx) => (
                    <tr key={idx} className="border-t border-white/10">
                      <td className="px-4 py-2 text-sm font-medium text-white">{cookie.name}</td>
                      <td className="px-4 py-2 text-sm text-white/60">{cookie.purpose}</td>
                      <td className="hidden px-4 py-2 text-sm text-white/40 sm:table-cell">{cookie.expiration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-5">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
          <HelpCircle className="h-5 w-5 text-orange-400" />
          Third-Party Cookies
        </h3>
        <p className="text-sm text-white/60">
          Our advertising partners may also set cookies when you interact with their ads. These are
          separate from Getnayi&apos;s cookies and are governed by each partner&apos;s privacy policy. We do
          not control these cookies.
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <button
          type="button"
          onClick={handleSavePreferences}
          className="flex h-12 w-full items-center justify-center rounded-full bg-orange-500 text-sm font-semibold text-white transition-colors hover:bg-orange-600"
        >
          {saved ? "Preferences saved" : "Save Preferences"}
        </button>
        <button
          type="button"
          onClick={exportSettings}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
        >
          <Download className="h-4 w-4" />
          Export Settings
        </button>
      </div>

      <div className="mt-8 rounded-xl border border-white/10 bg-white/5 p-5">
        <h3 className="mb-3 text-sm font-semibold text-white">Frequently Asked Questions</h3>
        <div className="space-y-4 text-sm text-white/60">
          <div>
            <h4 className="font-semibold text-white">What are cookies?</h4>
            <p className="mt-1">
              Small text files stored on your device that help websites remember your preferences.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-white">Can I delete cookies manually?</h4>
            <p className="mt-1">Yes, you can delete cookies through your browser settings at any time.</p>
          </div>
          <div>
            <h4 className="font-semibold text-white">What happens if I disable analytics cookies?</h4>
            <p className="mt-1">
              We won&apos;t be able to gather statistics about how you use Getnayi, but core functionality
              will remain unchanged.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-5">
        <h3 className="mb-2 text-sm font-semibold text-white">Questions?</h3>
        <p className="text-sm text-white/60">
          Contact{" "}
          <a
            href="mailto:privacy@getnayi.com"
            className="font-medium text-orange-400 transition-colors hover:text-orange-300"
          >
            privacy@getnayi.com
          </a>{" "}
          for cookie-related inquiries.
        </p>
      </div>
    </main>
  );
}
