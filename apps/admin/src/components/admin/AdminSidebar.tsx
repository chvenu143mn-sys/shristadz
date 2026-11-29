"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
  Tag,
  Bell,
  FileText,
  IndianRupee,
  HardDrive,
  ScrollText,
  Activity,
  ShieldCheck,
  Wrench,
  Scale,
  CircleUser,
  MessageSquare,
  Upload,
  Share2,
  Package,
  SearchX,
  Target,
  HeartPulse,
  FileWarning,
  Rocket,
  LineChart,
  Clock,
  BadgePercent,
  Gauge,
  Menu,
  X,
  ChevronDown,
  FileCheck2,
  Smartphone,
  ListOrdered,
  Megaphone,
} from "lucide-react";
import { cn } from "@/utils/cn";

const navGroups = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/cohorts", label: "Retention", icon: Activity },
    ],
  },
  {
    label: "Content & Discovery",
    items: [
      { href: "/videos", label: "Videos", icon: Video },
      { href: "/deals", label: "Deals", icon: Tag },
      { href: "/deal-categories", label: "Deal Slots", icon: IndianRupee },
      { href: "/categories", label: "Categories", icon: FolderOpen },
      { href: "/moderation", label: "Moderation", icon: ShieldAlert },
      { href: "/reports", label: "Reports", icon: Flag },
      { href: "/comments", label: "Comments", icon: MessageSquare },
      { href: "/uploads", label: "Uploads", icon: Upload },
      { href: "/catalog", label: "Catalog", icon: Package },
      { href: "/ops/feed", label: "Feed Ops", icon: Activity },
      { href: "/content", label: "CMS", icon: FileText },
    ],
  },
  {
    label: "People & Businesses",
    items: [
      { href: "/users", label: "Users", icon: Users },
      { href: "/creators", label: "Creators", icon: Sparkles },
      { href: "/brands", label: "Brands", icon: Store },
      { href: "/promotions", label: "Promotions", icon: BadgePercent },
      { href: "/pilots", label: "Brand Pilots", icon: Rocket },
      { href: "/applications", label: "Applications", icon: FileCheck2 },
    ],
  },
  {
    label: "Growth & Insights",
    items: [
      { href: "/referrals", label: "Referrals", icon: Share2 },
      { href: "/waitlist", label: "Waitlist · Archive", icon: Clock },
      { href: "/search-misses", label: "Search Misses", icon: SearchX },
      { href: "/intent", label: "Intent Funnel", icon: Target },
      { href: "/brand-dashboard", label: "Brand Dashboard", icon: LineChart },
    ],
  },
  {
    label: "Messaging",
    items: [
      { href: "/notifications", label: "Broadcasts", icon: Bell },
      { href: "/campaigns", label: "Campaigns", icon: Megaphone },
      { href: "/notifications/overview", label: "Overview", icon: Activity },
      { href: "/notifications/devices", label: "Native Devices", icon: Smartphone },
      { href: "/notifications/queue", label: "Delivery Queue", icon: ListOrdered },
      { href: "/push-health", label: "Push Health", icon: HeartPulse },
    ],
  },
  {
    label: "System & Security",
    items: [
      { href: "/pricing", label: "Pricing", icon: IndianRupee },
      { href: "/storage", label: "Storage", icon: HardDrive },
      { href: "/legal", label: "Legal Documents", icon: Scale },
      { href: "/legal-pending", label: "Legal Pending", icon: FileWarning },
      { href: "/audit-logs", label: "Audit Logs", icon: ScrollText },
      { href: "/security", label: "Security", icon: ShieldCheck },
      { href: "/security/rate-limits", label: "Rate Limits", icon: Activity },
      { href: "/health", label: "System Health", icon: Activity },
      { href: "/scaling", label: "Scaling Alerts", icon: Gauge },
      { href: "/ops/monitor", label: "Integration", icon: Activity },
      { href: "/ops/admins", label: "Admin Access", icon: ShieldCheck },
      { href: "/ops/privacy", label: "Privacy & Deletion", icon: FileWarning },
      { href: "/ops/subscriptions", label: "Subscriptions", icon: IndianRupee },
      { href: "/ops/payments", label: "Payment Events", icon: IndianRupee },
      { href: "/ops/incidents", label: "Incidents", icon: FileWarning },
      { href: "/maintenance", label: "Maintenance", icon: Wrench },
      { href: "/profile", label: "Profile", icon: CircleUser },
    ],
  },
];

function NavContent({
  onNavigate,
  responsiveRail = false,
}: {
  onNavigate?: () => void;
  responsiveRail?: boolean;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const toggleGroup = (label: string) =>
    setCollapsed((prev) => (prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label]));
  return (
    <nav className={cn("flex flex-col gap-6 py-6", responsiveRail ? "px-2 lg:px-4" : "px-4")}>
      {navGroups.map((group) => {
        const isCollapsed = collapsed.includes(group.label);
        return (
          <div key={group.label}>
            <button
              type="button"
              onClick={() => toggleGroup(group.label)}
              aria-expanded={!isCollapsed}
              className={cn(
                "flex w-full items-center justify-between px-2 pb-2 text-micro font-semibold text-ink-3 hover:text-ink",
                responsiveRail && "justify-center lg:justify-between",
                responsiveRail && !isCollapsed && "hidden lg:flex"
              )}
            >
              <span className={responsiveRail ? "sr-only lg:not-sr-only" : undefined}>{group.label}</span>
              <ChevronDown
                size={14}
                className={cn("transition-transform duration-state", isCollapsed && "-rotate-90")}
              />
            </button>
            {!isCollapsed && (
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(item.href + "/");
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        title={responsiveRail ? item.label : undefined}
                        className={cn(
                          "flex items-center gap-3 rounded-rsm px-2 py-2 text-label transition-colors duration-state ease-calm",
                          responsiveRail && "justify-center lg:justify-start",
                          active ? "bg-white/8 text-ink" : "text-ink-2 hover:bg-white/4 hover:text-ink"
                        )}
                      >
                        <Icon size={17} strokeWidth={2} className={active ? "text-accent" : undefined} />
                        <span className={responsiveRail ? "sr-only lg:not-sr-only" : undefined}>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function AdminSidebar() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const trigger = triggerRef.current;
    panelRef.current?.querySelector<HTMLElement>("[data-admin-drawer-close]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      (previous ?? trigger)?.focus?.();
    };
  }, [open]);

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-nav hidden w-16 flex-col border-r border-line bg-bg md:flex lg:w-60">
        <div className="flex h-14 shrink-0 items-center justify-center gap-2.5 border-b border-line px-5 lg:justify-start">
          <span className="flex h-7 w-7 items-center justify-center rounded-rsm bg-accent text-[15px] font-bold text-accent-ink">G</span>
          <span className="hidden text-body font-semibold text-ink lg:inline">Getnayi Admin</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavContent responsiveRail />
        </div>
      </aside>

      <button
        type="button"
        ref={triggerRef}
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="fixed left-4 top-3.5 z-nav flex h-9 w-9 items-center justify-center rounded-rsm border border-line bg-surface text-ink md:hidden"
      >
        <Menu size={18} />
      </button>

      {open && (
        <div className="fixed inset-0 z-sheet md:hidden">
          <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setOpen(false)} aria-hidden />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
            className="absolute inset-y-0 left-0 w-64 border-r border-line bg-bg shadow-float animate-fade-in overflow-y-auto"
          >
            <div className="flex h-14 items-center justify-between border-b border-line px-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-rsm bg-accent text-[15px] font-bold text-accent-ink">G</span>
                <span className="text-body font-semibold text-ink">Getnayi Admin</span>
              </div>
              <button type="button" aria-label="Close menu" data-admin-drawer-close onClick={() => setOpen(false)} className="text-ink-2 hover:text-ink">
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
