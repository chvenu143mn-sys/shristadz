import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminBell } from "@/components/admin/AdminBell";
import { Avatar } from "@/lib/ui/Avatar";
import { LogOut } from "lucide-react";
import { signOutAdmin } from "@/lib/supabase/actions";
import { requireAdmin } from "@/lib/routes";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  // Route guard - verify admin access on every request
  const { adminRole } = await requireAdmin();
  
  return (
    <div className="min-h-screen bg-bg text-ink">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-label focus:font-semibold focus:text-accent-ink"
      >
        Skip to content
      </a>
      <AdminSidebar />
      <div className="md:pl-16 lg:pl-60">
        <header className="sticky top-0 z-header flex h-14 items-center justify-between gap-4 border-b border-line bg-bg/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3 pl-12 md:pl-0">
            <span className="text-label font-semibold text-ink-2">Admin console</span>
          </div>
          <div className="flex items-center gap-3">
            <AdminBell />
            <span className="hidden rounded-full bg-accent-soft px-2.5 py-1 text-micro font-medium text-accent sm:inline">
              {adminRole === "SUPER_ADMIN" ? "Super Admin" : "Admin"}
            </span>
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
        <main id="admin-main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
