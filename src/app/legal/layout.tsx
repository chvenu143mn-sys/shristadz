import type { Metadata } from "next";
import "@/features/legal/legal.css";

export const metadata: Metadata = {
  title: {
    default: "Legal & Policies",
    template: "%s | Getnayi",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return <main id="main" className="lg-root">{children}</main>;
}
