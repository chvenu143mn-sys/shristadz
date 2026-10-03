import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Getnayi",
  robots: { index: false, follow: false },
};

// Middleware normally intercepts "/" before this renders (308 → /feed).
// This is the fallback for direct renders (e.g. middleware skipped in tests).
export default function LandingPage() {
  permanentRedirect("/feed");
}
