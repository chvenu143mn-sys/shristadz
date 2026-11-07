import Link from "next/link";

/**
 * Global legal footer strip (main app surface). Provides the persistent,
 * discoverable entry point to the Cookie Policy / Cookie Settings surface.
 * Rendered at the end of .sh-main, not fixed, so it never overlaps content
 * or the bottom navigation.
 */
export function LegalFooter() {
  return (
    <nav aria-label="Legal" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pb-4 pt-2 text-[12px] text-ink-3">
      <span>© {new Date().getFullYear()} Getnayi</span>
      <Link href="/legal/terms" className="hover:text-ink">
        Terms
      </Link>
      <Link href="/privacy" className="hover:text-ink">
        Privacy
      </Link>
      <Link href="/legal/cookies" className="hover:text-ink">
        Cookie Settings
      </Link>
    </nav>
  );
}
