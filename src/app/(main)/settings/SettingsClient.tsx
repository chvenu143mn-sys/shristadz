"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import {
  ChevronLeft,
  Shield,
  ShieldCheck,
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
import { invalidateFlowRole } from "@/lib/flow/client-role";
import { Sheet } from "@/lib/ui/Sheet";
import type { BrandPathRow } from "@/lib/account-paths";
import "@/features/settings/settings.css";
import { useContent } from "@/lib/use-content";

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
  /**
   * Brand surfaces are globally disabled (AppSetting brand_features_enabled).
   * When true the Brand account row is hidden entirely.
   */
  brandHidden?: boolean;
};

export function SettingsClient({
  me,
  blockedCount,
  quota,
  accountSection,
  canSeeBilling,
  brandHidden,
}: Props) {
  const router = useRouter();
  const goBack = useBack();
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { entries: t } = useContent({
    "ui.back_label": "Back",
    "settings.topbar": "Settings",
    "settings.edit_profile": "Edit profile",
    "settings.section_account": "Your Getnayi Account",
    "settings.section_general": "General",
    "settings.section_subscription": "Subscription",
    "settings.section_trust": "Trust and safety",
    "settings.section_data": "Data and legal",
    "settings.row_personal": "Personal",
    "settings.row_creator": "Creator",
    "settings.row_brand": "Brand",
    "settings.uploads_left": "{used}/{limit} uploads left",
    "settings.row_notifications": "Notifications",
    "settings.row_price_alerts": "Price alerts",
    "settings.row_deals": "Deals",
    "settings.row_your_videos": "Your videos",
    "settings.row_creator_trust": "Creator trust",
    "settings.row_plan_billing": "Plan & billing",
    "settings.row_privacy": "Privacy",
    "settings.row_security": "Security",
    "settings.row_blocked": "Blocked accounts",
    "settings.blocked_count": "{count} blocked",
    "settings.row_account_data": "Account data",
    "settings.row_account_value": "Download or delete",
    "settings.row_legal": "Legal & policies",
    "settings.row_feedback": "Send feedback",
    "settings.row_feedback_value": "Ideas, bugs, praise",
    "settings.row_help": "Help & support",
    "settings.sign_out": "Sign out",
    "settings.sign_out_title": "Sign out?",
    "settings.sign_out_text": "You'll need to sign back in to use Getnayi.",
    "settings.cancel": "Cancel",
    "settings.signing_out": "Signing out…",
  });

  const ACCOUNT: SettingItem[] = accountSection
    ? [
        {
          id: "account-personal",
          icon: <User size={20} />,
          label: t["settings.row_personal"],
          value: accountSection.personal.label,
        },
        {
          id: "account-creator",
          icon: <Sparkles size={20} />,
          label: t["settings.row_creator"],
          value:
            accountSection.creator.state === "ACTIVE"
              ? `${accountSection.creator.label} ${t["settings.uploads_left"]
                  .replace("{used}", String(quota.remaining))
                  .replace("{limit}", String(quota.limit))}`
              : accountSection.creator.label,
          href: accountSection.creator.href,
        },
        ...(!brandHidden
          ? [
              {
                id: "account-brand",
                icon: <Briefcase size={20} />,
                label: t["settings.row_brand"],
                value: accountSection.brand.label,
                href: accountSection.brand.href,
              },
            ]
          : []),
      ]
    : [];

  const GENERAL: SettingItem[] = [
    {
      id: "notifications",
      icon: <Bell size={20} />,
      label: t["settings.row_notifications"],
      href: "/settings/notifications",
    },
    {
      id: "alerts",
      icon: <BellRing size={20} />,
      label: t["settings.row_price_alerts"],
      href: "/alerts",
    },
    {
      id: "deals",
      icon: <Tag size={20} />,
      label: t["settings.row_deals"],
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
            label: t["settings.row_your_videos"],
            href: "/settings/media",
          },
          {
            id: "creator-trust",
            icon: <ShieldCheck size={20} />,
            label: t["settings.row_creator_trust"],
            href: "/settings/creator",
          },
        ]
      : []),
  ];

  const SUBSCRIPTION: SettingItem[] = [
    {
      id: "billing",
      icon: <CreditCard size={20} />,
      label: t["settings.row_plan_billing"],
      href: "/settings/billing",
    },
  ];

  const TRUST: SettingItem[] = [
    {
      id: "privacy",
      icon: <Globe size={20} />,
      label: t["settings.row_privacy"],
      href: "/settings/privacy",
    },
    {
      id: "security",
      icon: <Shield size={20} />,
      label: t["settings.row_security"],
      href: "/settings/security",
    },
    {
      id: "blocked",
      icon: <Flag size={20} />,
      label: t["settings.row_blocked"],
      value: blockedCount > 0 ? t["settings.blocked_count"].replace("{count}", String(blockedCount)) : undefined,
      href: "/settings/blocked",
    },
  ];

  const DATA: SettingItem[] = [
    {
      id: "account",
      icon: <Download size={20} />,
      label: t["settings.row_account_data"],
      value: t["settings.row_account_value"],
      href: "/settings/account",
    },
    {
      id: "legal",
      icon: <FileText size={20} />,
      label: t["settings.row_legal"],
      href: "/settings/legal",
    },
    {
      id: "feedback",
      icon: <MessageSquareQuote size={20} />,
      label: t["settings.row_feedback"],
      value: t["settings.row_feedback_value"],
      href: "/settings/feedback",
    },
    {
      id: "help",
      icon: <HelpCircle size={20} />,
      label: t["settings.row_help"],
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
      invalidateFlowRole();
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
          <button type="button" aria-label={t["ui.back_label"]} onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.topbar"]}</h1>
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
              {t["settings.edit_profile"]}
            </button>
          </div>
        </section>

        {ACCOUNT.length > 0 && (
          <section className="st-section">
            <p className="st-section-head">{t["settings.section_account"]}</p>
            {renderGroup(ACCOUNT)}
          </section>
        )}

        <section className="st-section">
          <p className="st-section-head">{t["settings.section_general"]}</p>
          {renderGroup(GENERAL)}
        </section>

        {canSeeBilling && (
          <section className="st-section">
            <p className="st-section-head">{t["settings.section_subscription"]}</p>
            {renderGroup(SUBSCRIPTION)}
          </section>
        )}

        <section className="st-section">
          <p className="st-section-head">{t["settings.section_trust"]}</p>
          {renderGroup(TRUST)}
        </section>

        <section className="st-section">
          <p className="st-section-head">{t["settings.section_data"]}</p>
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
                  {t["settings.sign_out"]}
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
            <h3 className="st-sheetTitle">{t["settings.sign_out_title"]}</h3>
            <p className="st-sheetText">{t["settings.sign_out_text"]}</p>
          </div>
          <div className="st-sheetActions">
            <button type="button" className="st-btn st-btn--secondary st-btn--full" onClick={() => setConfirmingLogout(false)}>
              {t["settings.cancel"]}
            </button>
            <button
              type="button"
              className="st-btn st-btn--destructive st-btn--full"
              disabled={loggingOut}
              onClick={handleLogout}
            >
              {loggingOut ? t["settings.signing_out"] : t["settings.sign_out"]}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}