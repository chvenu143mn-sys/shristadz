import type { Metadata } from "next";

// One place that keeps every auth surface out of the index. These routes carry
// no indexable content and previously emitted no robots tag at all, while the
// root layout's (now removed) default canonical pointed them at a redirecting
// URL  -  so they were both indexable and mis-canonicalised. Pages here may still
// override `robots` if one ever needs to be indexed (none should).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  // Target for the root layout's skip-to-content link.
  return <div id="main" tabIndex={-1}>{children}</div>;
}
