import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminBell } from "@/components/admin/AdminBell";
import { Avatar } from "@/components/ui/Avatar";
import { LogOut, Search } from "lucide-react";
import { signOutAdmin } from "@/lib/supabase/actions";
import { requireAdmin } from "@/lib/routes";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  // Route guard - verify admin access on every request
  await requireAdmin();
  
  return (
    <div className="min-h-screen bg-bg text-ink">
      <AdminSidebar />
      <div className="lg:pl-60">
        <header className="sticky top-0 z-header flex h-14 items-center justify-between gap-4 border-b border-line bg-bg/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3 pl-12 lg:pl-0">
            <div className="relative w-full max-w-xs">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                placeholder="Search admin"
                className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <AdminBell />
            <span className="hidden rounded-full bg-accent-soft px-2.5 py-1 text-micro font-medium text-accent sm:inline">Super Admin</span>
            <Avatar alt="Shristy Admin" size={32} />
            <form action={signOutAdmin}>
              <button
                type="submit"
                aria-label="Sign out"
                title="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-rsm border border-line bg-surface text-ink-3 transition-colors hover:border-line-strong hover:text-ink"
              >
                <LogOut size={15} />
              </button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
