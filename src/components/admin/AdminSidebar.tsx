"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  BarChart3,
  Video,
  FolderOpen,
  ShieldAlert,
  Flag,
  Users,
  Sparkles,
  Store,
  Bell,
  FileText,
  Settings,
  ToggleRight,
  HardDrive,
  ScrollText,
  Activity,
  KeyRound,
  ShieldCheck,
  DatabaseBackup,
  Wrench,
  CircleUser,
  LifeBuoy,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/utils/cn";

const navGroups = [
  {
    label: "Overview",
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Content",
    items: [
      { href: "/admin/videos", label: "Videos", icon: Video },
      { href: "/admin/categories", label: "Categories", icon: FolderOpen },
      { href: "/admin/moderation", label: "Moderation", icon: ShieldAlert },
      { href: "/admin/reports", label: "Reports", icon: Flag },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/admin/users", label: "Users", icon: Users },
      { href: "/admin/creators", label: "Creators", icon: Sparkles },
      { href: "/admin/brands", label: "Brands", icon: Store },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin/notifications", label: "Notifications", icon: Bell },
      { href: "/admin/cms", label: "CMS Pages", icon: FileText },
      { href: "/admin/settings", label: "Settings", icon: Settings },
      { href: "/admin/feature-flags", label: "Feature Flags", icon: ToggleRight },
      { href: "/admin/storage", label: "Storage", icon: HardDrive },
      { href: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText },
      { href: "/admin/health", label: "System Health", icon: Activity },
      { href: "/admin/api-keys", label: "API Keys", icon: KeyRound },
      { href: "/admin/security", label: "Security", icon: ShieldCheck },
      { href: "/admin/backup", label: "Backup", icon: DatabaseBackup },
      { href: "/admin/maintenance", label: "Maintenance", icon: Wrench },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/admin/profile", label: "Profile", icon: CircleUser },
      { href: "/admin/support", label: "Support Tickets", icon: LifeBuoy },
    ],
  },
];

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-6 px-4 py-6">
      {navGroups.map((group) => (
        <div key={group.label}>
          <p className="px-2 pb-2 text-micro font-semibold text-ink-3">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center gap-3 rounded-rsm px-2 py-2 text-label transition-colors duration-state ease-calm",
                      active ? "bg-white/8 text-ink" : "text-ink-2 hover:bg-white/4 hover:text-ink"
                    )}
                  >
                    <Icon size={17} strokeWidth={2} className={active ? "text-accent" : undefined} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AdminSidebar() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-bg lg:flex">
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-5">
          <span className="flex h-7 w-7 items-center justify-center rounded-rsm bg-accent text-[15px] font-bold text-accent-ink">G</span>
          <span className="text-body font-semibold text-ink">Getnayi Admin</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavContent />
        </div>
      </aside>

      <button
        type="button"
        aria-label="Open menu"
        onClick={() => setOpen(true)}
        className="fixed left-4 top-3.5 z-40 flex h-9 w-9 items-center justify-center rounded-rsm border border-line bg-surface text-ink lg:hidden"
      >
        <Menu size={18} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-64 border-r border-line bg-bg shadow-float animate-fade-in overflow-y-auto">
            <div className="flex h-14 items-center justify-between border-b border-line px-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-rsm bg-accent text-[15px] font-bold text-accent-ink">G</span>
                <span className="text-body font-semibold text-ink">Getnayi Admin</span>
              </div>
              <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="text-ink-2 hover:text-ink">
                <X size={20} />
              </button>
            </div>
            <NavContent onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
