"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/** ⌘K / Ctrl+K focuses search from anywhere in the app. */
export function SearchHotkey() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (pathname === "/search") {
        document.getElementById("sh-search-q")?.focus();
        return;
      }
      router.push("/search");
      let attempts = 0;
      const focus = () => {
        const input = document.getElementById("sh-search-q") as HTMLInputElement | null;
        if (input) input.focus();
        else if (attempts++ < 20) requestAnimationFrame(focus);
      };
      requestAnimationFrame(focus);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname, router]);

  return null;
}
