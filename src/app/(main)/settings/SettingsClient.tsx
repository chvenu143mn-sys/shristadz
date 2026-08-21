"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Shield,
  Flag,
  Bell,
  Globe,
  LogOut,
  Film,
  FileText,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { TopBar } from "@/components/ui/TopBar";
import { Avatar } from "@/components/ui/Avatar";
import { signOut } from "@/lib/supabase/actions";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";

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

type Props = {
  me: Me;
  blockedCount: number;
};

export function SettingsClient({ me, blockedCount }: Props) {
  const router = useRouter();
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const SETTINGS: SettingItem[] = [
    {
      id: "notifications",
      icon: <Bell size={20} />,
      label: "Notifications",
      href: "/settings/notifications",
    },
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
    {
      id: "media",
      icon: <Film size={20} />,
      label: "Your videos",
      href: "/settings/media",
    },
    {
      id: "legal",
      icon: <FileText size={20} />,
      label: "Legal & policies",
      href: "/settings/legal",
    },
  ];

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
    } catch {
      setLoggingOut(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-bg">
      <TopBar title="Settings" showBack onBack={() => router.back()} />

      <div className="p-4 pb-24 pt-3">
        <section className="mb-6">
          <div className="flex items-center gap-3 rounded-rmd bg-surface-2 p-3">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={48} />
            <div className="flex-1 min-w-0">
              <p className="text-body font-semibold text-ink truncate">{me.name ?? me.username}</p>
              <p className="text-caption text-ink-3 truncate">@{me.username}</p>
            </div>
            <button
              onClick={() => router.push("/profile/edit")}
              className="text-caption font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-70"
            >
              Edit profile
            </button>
          </div>
        </section>

        <section className="rounded-rmd bg-surface-2">
          {SETTINGS.map((setting, index) => (
            <button
              key={setting.id}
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
                  className="text-ink-3"
                  style={{ transform: "rotate(90deg)" }}
                />
              </div>
            </button>
          ))}
        </section>

        <section className="mt-6 rounded-rmd bg-surface-2">
          <button
            onClick={() => setConfirmingLogout(true)}
            className="flex w-full items-center gap-3 px-4 py-4 text-left"
          >
            <LogOut size={20} strokeWidth={1.75} className="text-like" />
            <span className="text-body text-like">Sign out</span>
          </button>
        </section>
      </div>

      <Sheet open={confirmingLogout} onOpenChange={() => setConfirmingLogout(false)}>
        <div className="px-6 pb-8 pt-2">
          <div className="flex flex-col items-center text-center">
            <h3 className="text-headline text-ink">Sign out?</h3>
            <p className="mt-2 text-body text-ink-2">You&rsquo;ll need to sign back in to use Getnayi.</p>
          </div>
          <div className="mt-6 flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setConfirmingLogout(false)}>
              Cancel
            </Button>
            <Button variant="destructive" fullWidth loading={loggingOut} onClick={handleLogout}>
              Sign out
            </Button>
          </div>
        </div>
      </Sheet>
    </main>
  );
}
