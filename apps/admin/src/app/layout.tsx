import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Getnayi Admin",
  description: "Getnayi admin panel — content, moderation, analytics.",
  robots: { index: false, follow: false },
  other: {
    "strix-verification": "strix-verify-b00904f4fdce0920db437c827dc608be",
  },
};

export const viewport: Viewport = { themeColor: "#000000", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-bg text-ink min-h-[100dvh] font-sans antialiased">
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
