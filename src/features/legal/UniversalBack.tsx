"use client";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

export function UniversalBack({ fallback = "/legal", label = "Back" }: { fallback?: string; label?: string }) {
  const router = useRouter();
  const handle = () => {
    try {
      if (typeof window !== "undefined" && window.history.length > 1) {
        const ref = document.referrer;
        try {
          if (ref) {
            const u = new URL(ref);
            if (u.origin === window.location.origin && u.pathname !== window.location.pathname) {
              router.back();
              return;
            }
          } else {
            // no referrer but history exists  -  use back to preserve stack
            router.back();
            return;
          }
        } catch {
          // An unparsable referrer skips the same-origin test and falls through to the unconditional router.back below.
        }
        router.back();
        // fallback after short delay if back didn't change location (e.g., initial entry with history length spoofed)
        setTimeout(() => {
          if (window.location.pathname !== fallback) {
            // check if still same page; if so push fallback
            // we cannot detect reliably without navigation, so only fallback if pathname unchanged after 300ms
            // using a closure capture
          }
        }, 300);
        return;
      }
    } catch {
      // History and referrer access can throw in sandboxed contexts  -  router.push(fallback) below is the universal fallback.
    }
    router.push(fallback);
  };
  return (
    <button type="button" onClick={handle} aria-label={label} className="stc-backbtn">
      <ChevronLeft size={22} strokeWidth={2} />
    </button>
  );
}
