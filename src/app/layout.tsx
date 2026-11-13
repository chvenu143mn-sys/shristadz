import { ReticleDev } from './reticle-dev';
import { Geist } from "next/font/google";
import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
// NOTE: imported as `lazyLoad` because this file also exports the route
// segment control `export const dynamic = "force-dynamic"` - the names collide.
import lazyLoad from "next/dynamic";
import "./globals.css";import { Providers } from "@/providers";
import { siteUrl } from "@/lib/site";
import { getContent } from "@/lib/content";
import { VitalsReporter } from "@/components/VitalsReporter";
import { SplashScreen } from "@/components/pwa/SplashScreen";
import { ColdStartWarm } from "@/components/ColdStartWarm";
import { PersistentChrome } from "@/components/navigation/PersistentChrome";
import { RouteTransition } from "@/components/navigation/RouteTransition";
import "@/features/shell/shell.css";
import "@/features/native/native.css";

// Below-fold PWA utilities are deferred off the hydration critical path:
// none of them paint above the fold, so loading them after idle trims the
// initial JS execution and lets the feed reach first paint sooner.
// SplashScreen stays eager - it gates first paint and must run immediately.
const AppUpdater = lazyLoad(() => import("@/components/pwa/AppUpdater").then((m) => m.AppUpdater), {
  ssr: false,
  loading: () => null,
});
const PwaPrompts = lazyLoad(() => import("@/components/pwa/PwaPrompts").then((m) => m.PwaPrompts), {
  ssr: false,
  loading: () => null,
});
const OfflineIndicator = lazyLoad(() => import("@/components/pwa/OfflineIndicator").then((m) => m.OfflineIndicator), {
  ssr: false,
  loading: () => null,
});
const PwaSelfHeal = lazyLoad(() => import("@/components/pwa/PwaSelfHeal").then((m) => m.PwaSelfHeal), {
  ssr: false,
  loading: () => null,
});
const PullToRefresh = lazyLoad(() => import("@/components/pwa/PullToRefresh").then((m) => m.PullToRefresh), {
  ssr: false,
  loading: () => null,
});

// EVERY route must render dynamically. src/middleware.ts stamps a per-request
// nonce into the Content-Security-Policy RESPONSE header, and Next only writes
// that nonce onto its <script> tags when it renders per request. A prerendered
// page ships scripts with NO nonce while the header demands one, so the browser
// blocks every script and the page hangs on the splash screen forever (seen
// live on /signup, /forgot-password, /reset-password, /auth/verify-email and
// /legal/*). Do not add `dynamic = "force-static"` anywhere.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [siteName, defaultTitle, defaultDescription] = await Promise.all([
    getContent("site.name", "Getnayi"),
    getContent("seo.default_title", "Getnayi - Product Discovery Through Video Reviews"),
    getContent(
      "seo.default_description",
      "Getnayi is India's video-first social commerce platform: creators post real product videos, viewers shop what they discover."
    ),
  ]);
  return {
    metadataBase: new URL(siteUrl()),
    title: {
      default: defaultTitle,
      template: `%s | ${siteName}`,
    },
    description: defaultDescription,
    manifest: "/manifest.json",
    openGraph: {
      title: defaultTitle,
      description: defaultDescription,
      type: "website",
      siteName,
      locale: "en_IN",
      images: [{ url: "/social/og-image.png", width: 1200, height: 630, alt: defaultTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description: defaultDescription,
      images: ["/social/og-image.png"],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: siteName,
    },
    icons: {
      icon: [
        { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
        { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
        { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      shortcut: ["/favicon-48x48.png"],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    other: {
      "mobile-web-app-capable": "yes",
    },
  };
}

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
};

const SPLASH_SCREENS: { size: string; width: number; height: number; ratio: number }[] = [
  { size: "1320x2868", width: 440, height: 956, ratio: 3 },
  { size: "1290x2796", width: 430, height: 932, ratio: 3 },
  { size: "1284x2778", width: 428, height: 926, ratio: 3 },
  { size: "1170x2532", width: 390, height: 844, ratio: 3 },
  { size: "1179x2556", width: 393, height: 852, ratio: 3 },
  { size: "1125x2436", width: 375, height: 812, ratio: 3 },
  { size: "1242x2688", width: 414, height: 896, ratio: 3 },
  { size: "828x1792", width: 414, height: 896, ratio: 2 },
  { size: "750x1334", width: 375, height: 667, ratio: 2 },
  { size: "2048x2732", width: 1024, height: 1366, ratio: 2 },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Structured data must use the SAME host as rel=canonical / sitemap /
  // robots.txt (https://www.getnayi.com). Hardcoded apex URLs here advertised an
  // origin that only exists to redirect.
  const site = siteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Brand",
        "@id": `${site}/#brand`,
        name: "Getnayi",
        url: site,
        logo: `${site}/icons/icon-512.png`,
      },
      {
        "@type": "Organization",
        "@id": `${site}/#organization`,
        name: "Getnayi",
        url: site,
        sameAs: [
          "https://www.instagram.com/getnayi",
          "https://twitter.com/getnayi",
        ],
        logo: `${site}/icons/icon-512.png`,
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: "support@getnayi.com",
          availableLanguage: ["en", "hi"],
        },
        address: {
          "@type": "PostalAddress",
          addressCountry: "IN",
          addressLocality: "India",
        },
      },
      {
        "@type": "WebSite",
        "@id": `${site}/#website`,
        url: site,
        name: "Getnayi",
        publisher: { "@id": `${site}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${site}/search/results?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "ItemList",
        "@id": `${site}/#products`,
        name: "Product Videos on Getnayi",
        description: "Browse product discovery videos, reviews, tutorials, and demos from creators and brands.",
        numberOfItems: "10000+",
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${site}/#softwareapplication`,
        name: "Getnayi",
        url: site,
        applicationCategory: "ShoppingApplication",
        operatingSystem: "Web",
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
        publisher: { "@id": `${site}/#organization` },
        description:
          "Getnayi is a video-first social commerce platform where creators share short product videos and viewers shop the looks they see. Discover products through authentic reviews, tutorials, and demos.",
      },
    ],
  };
  return (
    <html lang="en" className={`dark ${geistSans.variable}`}>
      <head>
        {(() => {
          const origins: string[] = [];
          const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
          if (supabaseUrl) {
            try {
              origins.push(new URL(supabaseUrl).origin);
            } catch {
              // ignore malformed env
            }
          }
          // Bunny Stream + storage CDN origins (media heavy, worth early connect).
          origins.push("https://shristyz.b-cdn.net", "https://vz-7dd18b9a-902.b-cdn.net");
          return origins.map((o) => (
            <link key={o} rel="preconnect" href={o} crossOrigin="anonymous" />
          ));
        })()}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        {SPLASH_SCREENS.map(({ size, width, height, ratio }) => (
          <link
            key={size}
            rel="apple-touch-startup-image"
            href={`/splash/${size}.png`}
            media={`(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`}
          />
        ))}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="bg-bg text-ink min-h-[100dvh] font-sans antialiased">
        {/* WCAG 2.4.1 Bypass Blocks: the persistent nav (SideNav + bottom nav)
            precedes main content on every route, so keyboard users need a way
            past it without tabbing through every chrome link each time. */}
        <a href="#main" className="skip-to-content">
          Skip to content
        </a>
        {process.env.NODE_ENV === 'development' && process.env.RETICLE_TOKEN && process.env.RETICLE_ROOT ? (
          <ReticleDev token={process.env.RETICLE_TOKEN} root={process.env.RETICLE_ROOT} />
        ) : null}
        <SplashScreen />
        <ColdStartWarm />
        <Providers>
          {children}
          <RouteTransition />
          <PersistentChrome />
          <AppUpdater />
        </Providers>
        <VitalsReporter />
        <SpeedInsights />
        <PwaPrompts />
        <OfflineIndicator />
        <PwaSelfHeal />
        <PullToRefresh />
      </body>
    </html>
  );
}
