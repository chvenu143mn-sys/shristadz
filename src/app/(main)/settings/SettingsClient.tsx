"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import {
  ChevronLeft,
  Shield,
  Flag,
  Bell,
  BellRing,
  Globe,
  LogOut,
  Film,
  FileText,
  Download,
  ChevronRight,
  Gauge,
  Sparkles,
  Tag,
  Upload,
  HelpCircle,
  MessageSquareQuote,
  User,
  Briefcase,
  CreditCard,
} from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
import { signOut } from "@/lib/supabase/actions";
import { resetAnalytics } from "@/services/analytics";
import { Sheet } from "@/lib/ui/Sheet";
import type { BrandPathRow } from "@/lib/account-paths";
import "@/features/settings/settings.css";

interface SettingItem {
  id: string;
  icon: React.ReactNode;
  label: string;
  value?: string;
  href?: string;
}

type Me = {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
};

type AccountRow = Omit<BrandPathRow, "state"> & { state: string };

type AccountSection = {
  personal: AccountRow;
  creator: AccountRow;
  brand: AccountRow;
};

type Props = {
  me: Me;
  role: string;
  blockedCount: number;
  quota: { used: number; limit: number; remaining: number };
  accountSection?: AccountSection;
  /**
   * Approved brands and creators only. The Account rows above always render,
   * so an unqualified user still has a route into both application flows  -  they
   * are simply never offered a plan they could not activate.
   */
  canSeeBilling: boolean;
};

export function SettingsClient({
  me,
  blockedCount,
  quota,
  accountSection,
  canSeeBilling,
}: Props) {
  const router = useRouter();
  const goBack = useBack();
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const ACCOUNT: SettingItem[] = accountSection
    ? [
        {
          id: "account-personal",
          icon: <User size={20} />,
          label: "Personal",
          value: accountSection.personal.label,
        },
        {
          id: "account-creator",
          icon: <Sparkles size={20} />,
          label: "Creator",
          value:
            accountSection.creator.state === "ACTIVE"
              ? `${accountSection.creator.label} ${quota.remaining}/${quota.limit} uploads left`
              : accountSection.creator.label,
          href: accountSection.creator.href,
        },
        {
          id: "account-brand",
          icon: <Briefcase size={20} />,
          label: "Brand",
          value: accountSection.brand.label,
          href: accountSection.brand.href,
        },
      ]
    : [];

  const GENERAL: SettingItem[] = [
    {
      id: "notifications",
      icon: <Bell size={20} />,
      label: "Notifications",
      href: "/settings/notifications",
    },
    {
      id: "alerts",
      icon: <BellRing size={20} />,
      label: "Price alerts",
      href: "/alerts",
    },
    {
      id: "deals",
      icon: <Tag size={20} />,
      label: "Deals",
      href: "/deals",
    },
    // "Your videos" opens the creator media console (and an "Upload a video"
    // action when empty). An account without creator capability can never
    // fill it, so the row is hidden rather than shown as a permanent empty
    // page. ACTIVE is creatorPathState's capability state, mappable 1:1 onto
    // hasCreatorCapability  -  the same predicate /upload enforces.
    ...(accountSection?.creator.state === "ACTIVE"
      ? [
          {
            id: "media",
            icon: <Film size={20} />,
            label: "Your videos",
            href: "/settings/media",
          },
        ]
      : []),
  ];

  const SUBSCRIPTION: SettingItem[] = [
    {
      id: "billing",
      icon: <CreditCard size={20} />,
      label: "Plan & billing",
      href: "/settings/billing",
    },
  ];

  const TRUST: SettingItem[] = [
    {
      id: "privacy",
      icon: <Globe size={20} />,
      label: "Privacy",
      href: "/settings/privacy",
    },
    {
      id: "security",
      icon: <Shield size={20} />,
      label: "Security",
      href: "/settings/security",
    },
    {
      id: "blocked",
      icon: <Flag size={20} />,
      label: "Blocked accounts",
      value: blockedCount > 0 ? `${blockedCount} blocked` : undefined,
      href: "/settings/blocked",
    },
  ];

  const DATA: SettingItem[] = [
    {
      id: "account",
      icon: <Download size={20} />,
      label: "Account data",
      value: "Download or delete",
      href: "/settings/account",
    },
    {
      id: "legal",
      icon: <FileText size={20} />,
      label: "Legal & policies",
      href: "/settings/legal",
    },
    {
      id: "feedback",
      icon: <MessageSquareQuote size={20} />,
      label: "Send feedback",
      value: "Ideas, bugs, praise",
      href: "/settings/feedback",
    },
    {
      id: "help",
      icon: <HelpCircle size={20} />,
      label: "Help & support",
      href: "/help",
    },
  ];

  const renderGroup = (items: SettingItem[]) => (
    <div className="st-card">
      {items.map((setting) => {
        const href = setting.href;
        return (
          <button
            key={setting.id}
            aria-disabled={href ? undefined : true}
            onClick={href ? () => router.push(href) : undefined}
            className={href ? "st-row" : "st-row st-row--static"}
          >
            <span className="st-row-left">
              <span className="st-icon-circle">
                <span style={{ display: "flex", color: "var(--st-ink-3)" }}>{setting.icon}</span>
              </span>
              <span className="st-row-title">{setting.label}</span>
            </span>
            <span className="st-row-right">
              {setting.value && <span className="st-row-value">{setting.value}</span>}
              {href && (
                <span className="st-chevron">
                  <ChevronRight size={18} strokeWidth={1.75} />
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      resetAnalytics();
      await signOut();
    } catch {
      setLoggingOut(false);
    }
  };

  return (
    <div className="st-root" role="main">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Settings</h1>
        </div>
      </header>

      <div className="st-shell" style={{ paddingTop: 16, paddingBottom: 24 }}>
        <section>
          <div className="st-profileHead">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={48} />
            <div className="st-profileHeadBody">
              <p className="st-profileName">{me.name ?? me.username}</p>
              <p className="st-profileHandle">@{me.username}</p>
            </div>
            <button type="button" onClick={() => router.push("/profile/edit")} className="st-linkBtn">
              Edit profile
            </button>
          </div>
        </section>

        {ACCOUNT.length > 0 && (
          <section className="st-section">
            <p className="st-section-head">Your Getnayi Account</p>
            {renderGroup(ACCOUNT)}
          </section>
        )}

        <section className="st-section">
          <p className="st-section-head">General</p>
          {renderGroup(GENERAL)}
        </section>

        {canSeeBilling && (
          <section className="st-section">
            <p className="st-section-head">Subscription</p>
            {renderGroup(SUBSCRIPTION)}
          </section>
        )}

        <section className="st-section">
          <p className="st-section-head">Trust and safety</p>
          {renderGroup(TRUST)}
        </section>

        <section className="st-section">
          <p className="st-section-head">Data and legal</p>
          {renderGroup(DATA)}
        </section>

        <section className="st-section">
          <div className="st-card">
            <button type="button" onClick={() => setConfirmingLogout(true)} className="st-row">
              <span className="st-row-left">
                <span className="st-icon-circle" style={{ color: "var(--st-error)", background: "rgba(229,72,77,.12)" }}>
                  <LogOut size={20} strokeWidth={1.75} />
                </span>
                <span className="st-row-title" style={{ color: "var(--st-error)" }}>
                  Sign out
                </span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </button>
          </div>
        </section>
      </div>

      <Sheet open={confirmingLogout} onOpenChange={() => setConfirmingLogout(false)}>
        <div className="st-sheetBody">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
            <h3 className="st-sheetTitle">Sign out?</h3>
            <p className="st-sheetText">You&rsquo;ll need to sign back in to use Getnayi.</p>
          </div>
          <div className="st-sheetActions">
            <button type="button" className="st-btn st-btn--secondary st-btn--full" onClick={() => setConfirmingLogout(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="st-btn st-btn--destructive st-btn--full"
              disabled={loggingOut}
              onClick={handleLogout}
            >
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}