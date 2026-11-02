import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "About Us - Video-First Product Discovery Platform",
  description:
    "Learn about Getnayi, India's video-first social commerce platform. Discover products through authentic reviews, tutorials, and demos from real creators. Built for Indian shoppers.",
  keywords: [
    "about getnayi",
    "product discovery platform",
    "video commerce",
    "social commerce",
    "Indian shoppers",
    "product reviews",
  ],
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About Us - Video-First Product Discovery Platform | Getnayi",
    description:
      "Learn about Getnayi, India's video-first social commerce platform built for Indian shoppers.",
    type: "website",
    siteName: "Getnayi",
  },
};

const FACTS: { label: string; body: string }[] = [
  { label: "Video first", body: "Every product is shown in real footage  -  worn, used, and demonstrated  -  never staged studio photos." },
  { label: "Honest by default", body: "Products carry disclosure labels: self-purchased, affiliate link, or paid partnership. You always know what you're looking at." },
  { label: "Made for India", body: "Built for Indian shoppers and creators. Phase 1 links out to the stores you already trust." },
];

export default function AboutPage() {
  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/" aria-label="Back" className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">About</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <h1 className="stc-h1">About Getnayi</h1>
          <p className="stc-lead">
            Getnayi is a video-first social commerce platform built for Indian shoppers. Instead of scrolling through staged product photos and unverifiable star
            ratings, you watch real people use real products in short videos  -  reviews, tutorials, and demos  -  then shop the ones that earn your trust. Every
            video is about one product, every product is linked to a store you already use, and every commercial relationship is disclosed upfront.
          </p>
          <div className="stc-stack">
            {FACTS.map((f) => (
              <section key={f.label} className="stc-card">
                <div className="stc-cardPad">
                  <h2 className="stc-cardTitle">{f.label}</h2>
                  <p className="stc-cardBody">{f.body}</p>
                </div>
              </section>
            ))}
          </div>
          <p className="stc-footnote">
            Creators publish product videos without a follower-count gate. Brands reach shoppers at the exact moment of purchase intent. Viewers filter by skin
            type, budget, and concern to find the answer to their specific doubt. Dekho, phir kharido  -  watch before you buy.
          </p>
        </div>
      </div>
    </div>
  );
}
