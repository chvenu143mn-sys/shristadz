import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getContent } from "@/lib/content";
import { getCmsPageMeta } from "@/lib/page-meta";
import "@/features/static/static.css";

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getCmsPageMeta("about");
  const title = cms.title ?? "About Us - Video-First Product Discovery Platform";
  const description =
    cms.description ?? "Getnayi is India's video-first shopping platform: creators show real products in short videos.";
  return {
    title,
    description,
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
      title: `${title} | Getnayi`,
      description,
      type: "website",
      siteName: "Getnayi",
    },
  };
}

const FALLBACK_FACTS: { label: string; body: string }[] = [
  { label: "Video first", body: "Every product is shown in real footage - worn, used, and demonstrated - never staged studio photos." },
  { label: "Honest by default", body: "Products carry disclosure labels: self-purchased, affiliate link, or paid partnership. You always know what you're looking at." },
  { label: "Made for India", body: "Built for Indian shoppers and creators. Phase 1 links out to the stores you already trust." },
];

export default async function AboutPage() {
  const topbar = await getContent("about.topbar", "About");
  const backLabel = await getContent("ui.back_label", "Back");
  const title = await getContent("about.title", "About Getnayi");
  const lead = await getContent(
    "about.lead",
    "Getnayi is a video-first social commerce platform built for Indian shoppers. Instead of scrolling through staged product photos and unverifiable star ratings, you watch real people use real products in short videos - reviews, tutorials, and demos - then shop the ones that earn your trust. Every video is about one product, every product is linked to a store you already use, and every commercial relationship is disclosed upfront."
  );
  const footnote = await getContent(
    "about.footnote",
    "Creators publish product videos without a follower-count gate. Brands reach shoppers at the exact moment of purchase intent. Viewers filter by skin type, budget, and concern to find the answer to their specific doubt. Dekho, phir kharido - watch before you buy."
  );
  const facts = await Promise.all(
    FALLBACK_FACTS.map(async (f, i) => ({
      label: await getContent(`about.fact.${i + 1}.label`, f.label),
      body: await getContent(`about.fact.${i + 1}.body`, f.body),
    }))
  );

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/" aria-label={backLabel} className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">{topbar}</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <h1 className="stc-h1">{title}</h1>
          <p className="stc-lead">{lead}</p>
          <div className="stc-stack">
            {facts.map((f) => (
              <section key={f.label} className="stc-card">
                <div className="stc-cardPad">
                  <h2 className="stc-cardTitle">{f.label}</h2>
                  <p className="stc-cardBody">{f.body}</p>
                </div>
              </section>
            ))}
          </div>
          <p className="stc-footnote">{footnote}</p>
        </div>
      </div>
    </div>
  );
}
