import { ReticleDev } from './reticle-dev';
import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { Providers } from "@/providers";
import { VitalsReporter } from "@/components/VitalsReporter";
import { RegisterSW } from "@/components/pwa/RegisterSW";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { OfflineIndicator } from "@/components/pwa/OfflineIndicator";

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
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Getnayi",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body className="bg-bg text-ink min-h-[100dvh] font-sans antialiased">{process.env.NODE_ENV === 'development' ? <ReticleDev /> : null}
        <Providers>{children}</Providers>
        <VitalsReporter />
        <SpeedInsights />
        <RegisterSW />
        <InstallPrompt />
        <OfflineIndicator />
      </body>
    </html>
  );
}
