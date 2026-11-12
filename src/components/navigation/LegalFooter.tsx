import Link from "next/link";
import { getContent } from "@/lib/content";

/**
 * Global legal footer strip (main app surface). Provides the persistent,
 * discoverable entry point to the Cookie Policy / Cookie Settings surface.
 * Rendered at the end of .sh-main, not fixed, so it never overlaps content
 * or the bottom navigation. Labels and copyright come from the CMS with
 * fallbacks.
 */
export async function LegalFooter() {
  const copyright = await getContent(
    "footer.copyright",
    `© ${new Date().getFullYear()} Getnayi`
  );
  const termsLabel = await getContent("footer.terms_label", "Terms");
  const privacyLabel = await getContent("footer.privacy_label", "Privacy");
  const cookiesLabel = await getContent("footer.cookies_label", "Cookie Settings");

  return (
    <nav aria-label="Legal" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pb-4 pt-2 text-[12px] text-ink-3">
      <span>{copyright}</span>
      <Link href="/legal/terms" className="hover:text-ink">
        {termsLabel}
      </Link>
      <Link href="/privacy" className="hover:text-ink">
        {privacyLabel}
      </Link>
      <Link href="/legal/cookies" className="hover:text-ink">
        {cookiesLabel}
      </Link>
    </nav>
  );
}
