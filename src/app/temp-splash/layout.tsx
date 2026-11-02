import type { Metadata } from "next";
import "./temp-splash.css";

export const metadata: Metadata = {
  title: "Getnayi  -  Splash Screen Studio (Preview)",
  description: "Redesigned native splash screen preview for Getnayi Video-First Social Commerce",
  robots: "noindex, nofollow",
};

export default function TempSplashLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="gn-splash-root">{children}</div>;
}
