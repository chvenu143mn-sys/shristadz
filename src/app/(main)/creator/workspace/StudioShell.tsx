"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, PlayCircle, BarChart3, Settings, CreditCard, ChevronLeft } from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
import { colors as C, radius as R } from "@/design-system";

export function StudioShell({
  user,
  plan,
  children,
}: {
  user: { name: string | null; username: string; image: string | null };
  plan: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const nav = [
    { href: "/creator/workspace", label: "Overview", icon: LayoutGrid, exact: true },
    { href: "/creator/workspace/videos", label: "Videos", icon: PlayCircle },
    { href: "/creator/workspace/analytics", label: "Analytics", icon: BarChart3 },
  ];

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  return (
    <div style={{ display: "flex", minHeight: "100dvh", background: C.bg }}>
      {/* Sidebar */}
      <aside
        style={{
          width: 232,
          flex: "none",
          borderRight: `1px solid ${C.line}`,
          background: C.surface,
          display: "flex",
          flexDirection: "column",
          padding: "20px 14px",
          position: "sticky",
          top: 0,
          height: "100dvh",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 6px 18px" }}>
          <Avatar src={user.image ?? undefined} alt={user.name ?? user.username} size={36} />
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {user.name ?? user.username}
            </p>
            <p style={{ margin: 0, fontSize: 12, color: C.ink3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {plan} plan
            </p>
          </div>
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {nav.map((item) => {
            const active = isActive(item.href, item.exact);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 42,
                  padding: "0 12px",
                  borderRadius: R.rmd,
                  background: active ? C.accentSoft : "transparent",
                  color: active ? C.accent : C.ink2,
                  fontWeight: 650,
                  fontSize: 14,
                  textDecoration: "none",
                }}
              >
                <Icon size={17} strokeWidth={2} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div style={{ flex: 1 }} />

        <div style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
          <Link
            href="/settings/billing"
            style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 42, padding: "0 12px", borderRadius: R.rmd, color: C.ink2, fontWeight: 650, fontSize: 14, textDecoration: "none" }}
          >
            <CreditCard size={17} strokeWidth={2} />
            Manage plan
          </Link>
          <Link
            href="/settings"
            style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 42, padding: "0 12px", borderRadius: R.rmd, color: C.ink2, fontWeight: 650, fontSize: 14, textDecoration: "none" }}
          >
            <Settings size={17} strokeWidth={2} />
            Settings
          </Link>
        </div>
      </aside>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0, padding: "28px 32px 64px", maxWidth: 1080, margin: "0 auto" }}>
        {children}
      </div>
    </div>
  );
}
