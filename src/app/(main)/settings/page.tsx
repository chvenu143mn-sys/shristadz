"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Shield, Flag, Bell, Globe, Lock, LogOut, CreditCard, FileText } from "lucide-react";
import { cn } from "@/utils/cn";

interface SettingItem {
  id: string;
  icon: React.ReactNode;
  label: string;
  value?: string;
  type?: "button" | "toggle" | "link";
  onToggle?: (enabled: boolean) => void;
  href?: string;
}

const SETTINGS: SettingItem[] = [
  {
    id: "notifications",
    icon: <Bell size={20} />,
    label: "Notifications",
    value: "Enabled",
    type: "link",
    href: "/settings/notifications",
  },
  {
    id: "privacy",
    icon: <Globe size={20} />,
    label: "Privacy",
    value: "Private Account",
    type: "link",
    href: "/settings/privacy",
  },
  {
    id: "security",
    icon: <Shield size={20} />,
    label: "Security & Login",
    type: "link",
    href: "/settings/security",
  },
  {
    id: "blocked",
    icon: <Flag size={20} />,
    label: "Blocked Accounts",
    value: "12 blocked",
    type: "link",
    href: "/settings/blocked",
  },
  {
    id: "media",
    icon: <CreditCard size={20} />,
    label: "Media Storage",
    value: "Keep uploaded videos",
    type: "link",
    href: "/settings/media",
  },
  {
    id: "legal",
    icon: <FileText size={20} />,
    label: "Legal & Policies",
    type: "link",
    href: "/settings/legal",
  },
];

export default function SettingsPage() {
  const router = useRouter();
  const [isDarkMode, setIsDarkMode] = useState(true);

  return (
    <main className="min-h-[100dvh] bg-bg">
      {/* Header */}
      <header className="sticky top-0 z-header border-b border-line bg-bg">
        <div className="flex items-center gap-2 px-4 py-2.5">
          <button
            onClick={() => router.back()}
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink active:scale-95"
          >
            <ArrowLeft size={24} strokeWidth={1.75} />
          </button>
          <h1 className="text-body font-semibold text-ink">Settings</h1>
        </div>
      </header>

      {/* Content */}
      <div className="p-4 pb-24 pt-3">
        {/* Profile Section */}
        <section className="mb-6">
          <div className="flex items-center gap-3 rounded-rmd bg-surface-2 p-3">
            {/* Avatar placeholder */}
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-title font-semibold text-ink">
              U
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-body font-semibold text-ink">Username</p>
              <p className="text-caption text-ink-3">@username â€¢ Personal</p>
            </div>
            <button
              onClick={() => router.push("/profile/edit")}
              className="text-caption font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
            >
              Edit profile
            </button>
          </div>
        </section>

        {/* Settings List */}
        <section className="rounded-rmd bg-surface-2">
          {SETTINGS.map((setting, index) => (
            <div key={setting.id}>
              {setting.type === "toggle" ? (
                <div 
                  className={cn(
                    "flex items-center justify-between p-4",
                    index !== SETTINGS.length - 1 && "border-b border-line"
                  )}
                  onClick={() => setting.onToggle?.(!setting.value)}
                >
                  <div className="flex items-center gap-3">
                    <div className="text-ink-3">{setting.icon}</div>
                    <span className="text-body text-ink">{setting.label}</span>
                  </div>
                  <button
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                      "relative h-6 w-11 rounded-full transition-colors duration-state ease-calm",
                      setting.value === "Enabled" || setting.value === "On"
                        ? "bg-white"
                        : "bg-surface-3"
                    )}
                  >
                    <div
                      className={cn(
                        "absolute top-0.5 h-5 w-5 rounded-full transition-transform duration-state ease-calm",
                        setting.value === "Enabled" || setting.value === "On"
                          ? "translate-x-5 bg-black"
                          : "translate-x-0.5 bg-ink-2"
                      )}
                    />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setting.href && router.push(setting.href)}
                  className={cn(
                    "flex w-full items-center justify-between p-4 text-left",
                    index !== SETTINGS.length - 1 && "border-b border-line"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="shrink-0 text-ink-3">{setting.icon}</div>
                    <span className="text-body text-ink">{setting.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {setting.value && (
                      <span className="text-caption text-ink-3">{setting.value}</span>
                    )}
                    <ArrowLeft
                      size={16}
                      className="-rotate-90 text-ink-3"
                      style={{ transform: "rotate(90deg)" }}
                    />
                  </div>
                </button>
              )}
            </div>
          ))}
        </section>

        {/* Danger Zone */}
        <section className="mt-6 rounded-rmd bg-surface-2">
          <div className="px-4 py-3">
            <h3 className="text-caption font-semibold text-ink">App Settings</h3>
          </div>
          
          {/* Dark Mode Toggle */}
          <div className="flex items-center justify-between px-4 py-4">
            <div className="flex items-center gap-3">
              <Lock size={20} className="text-ink-3" />
              <div>
                <p className="text-body text-ink">Dark mode</p>
                <p className="text-caption text-ink-3">Appearance preference</p>
              </div>
            </div>
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={cn(
                "relative h-6 w-11 rounded-full transition-colors duration-state ease-calm",
                isDarkMode ? "bg-white" : "bg-surface-3"
              )}
            >
              <div
                className={cn(
                  "absolute top-0.5 h-5 w-5 rounded-full transition-transform duration-state ease-calm",
                  isDarkMode ? "translate-x-5 bg-black" : "translate-x-0.5 bg-ink-2"
                )}
              />
            </button>
          </div>

          {/* Sign Out */}
          <button className="flex w-full items-center gap-3 px-4 py-4 text-left">
            <LogOut size={20} strokeWidth={1.75} className="text-like" />
            <span className="text-body text-like">Sign Out</span>
          </button>
        </section>
      </div>
    </main>
  );
}
