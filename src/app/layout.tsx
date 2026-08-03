import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/providers";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://getnayi.com"),
  title: {
    default: "Getnayi — Discover. Learn. Shop Confidently.",
    template: "%s | Getnayi",
  },
  description:
    "Short-form video product discovery. Find products through reviews, tutorials, and demos from creators and brands.",
  manifest: "/manifest.json",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Getnayi — Discover. Learn. Shop Confidently.",
    description:
      "Short-form video product discovery. Find products through reviews, tutorials, and demos from creators and brands.",
    type: "website",
    siteName: "Getnayi",
    locale: "en_US",
  },
  robots: {
    index: true,
    follow: true,
  },
  other: {
    "strix-verification": "strix-verify-b00904f4fdce0920db437c827dc608be",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-bg text-ink min-h-[100dvh] font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
