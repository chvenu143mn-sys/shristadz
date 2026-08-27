import { Geist, Geist_Mono } from "next/font/google";
import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Getnayi Admin",
  description: "Getnayi admin panel — content, moderation, analytics.",
  robots: { index: false, follow: false },
};

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const viewport: Viewport = { themeColor: "#000000", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable}`}>
      <body className="bg-bg text-ink min-h-[100dvh] font-sans antialiased">
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
