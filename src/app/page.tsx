import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Getnayi",
  robots: { index: false, follow: false },
};

// Middleware normally intercepts "/" before this renders (307 → /feed).
// This is the fallback for direct renders (e.g. middleware skipped in tests).
export default function LandingPage() {
  redirect("/feed");
}
