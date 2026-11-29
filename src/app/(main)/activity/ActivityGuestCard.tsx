import Link from "next/link";
import { Bell } from "lucide-react";

/**
 * One guest contract for the whole activity feature. The list used to render
 * this card while the detail page redirected to /login, so the same feature
 * answered a signed-out visitor two different ways. Both now render this.
 */
export function ActivityGuestCard({ redirectTo = "/activity" }: { redirectTo?: string }) {
  return (
    <div className="ac-empty">
      <Bell size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
      <p className="ac-empty-title">See what&rsquo;s happening</p>
      <p className="ac-empty-sub">
        Likes, comments, new followers, and price drops on things you saved - all in one place.
      </p>
      <Link href={`/login?redirect=${encodeURIComponent(redirectTo)}`} className="ac-cta">
        Sign in
      </Link>
    </div>
  );
}
