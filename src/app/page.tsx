import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Play, ShieldCheck, Tag, Wallet, Sparkles } from "lucide-react";
import { ReferralCapture } from "@/components/landing/ReferralCapture";
import { ABGate } from "@/components/landing/ABGate";
import { LandingForm } from "@/features/landing/LandingForm";
import "@/features/landing/landing.css";

export const metadata: Metadata = {
  title: "Dekho, phir kharido — watch before you buy",
  description: "Real people. Real products. Watch honest videos before you spend a rupee. Getnayi kills pre-purchase doubt — searchable by your skin type, budget, and concern.",
  alternates: { canonical: "/" },
  openGraph: { title: "Dekho, phir kharido — Getnayi", description: "Real people. Real products. Watch honest videos before you spend a rupee.", type: "website" },
};

const HEADLINES: Record<string, { headline: string; sub: string }> = {
  a: { headline: "Dekho. Phir kharido.", sub: "Real people. Real products. Watch honest videos before you spend a rupee." },
  b: { headline: "Har doubt ka video jawab.", sub: "Every purchase doubt, answered by a real video. Skin type, budget, concern — filter and decide." },
};

const DEMO_VIDEOS = [
  { title: "Vitamin C serum on oily skin", tag: "Skincare", duration: "0:42", budget: "Under ₹500" },
  { title: "Matte lipstick that survives chai", tag: "Makeup", duration: "0:38", budget: "Under ₹300" },
  { title: "Sunscreen with no white cast", tag: "Skincare", duration: "0:51", budget: "Under ₹500" },
  { title: "₹200 vs ₹2000 kajal — real test", tag: "Dupe", duration: "0:47", budget: "Under ₹300" },
  { title: "Curl cream for 3A curls, week 2", tag: "Hair", duration: "0:55", budget: "Under ₹1000" },
  { title: "Foundation shade match, 5 brands", tag: "Makeup", duration: "0:59", budget: "Under ₹1000" },
];

const DOUBTS = [
  { icon: Sparkles, title: "Skin like yours", body: "Filter reviews by skin type — oily, dry, combination. See the product on skin that actually matches yours." },
  { icon: Wallet, title: "Budget like yours", body: "Under ₹300, under ₹500, under ₹1000. Every video is tagged with what it really costs." },
  { icon: Tag, title: "Your exact doubt", body: "Will it suit me? Is it worth it? Is there a cheaper dupe? Search the doubt, get a video answer." },
];

export default async function LandingPage({ searchParams }: { searchParams: Promise<{ v?: string; ref?: string }> }) {
  const { v, ref } = await searchParams;
  const variant = v === "b" ? "b" : "a";
  const { headline, sub } = HEADLINES[variant];
  const signupHref = ref ? `/signup?ref=${encodeURIComponent(ref)}` : "/signup";
  return (
    <main className="ln-root">
      <Suspense fallback={null}><ReferralCapture /><ABGate /></Suspense>
      <div className="ln-shell">
        <header className="ln-header">
          <span className="ln-brand">Getnayi</span>
          <Link href="/feed" className="ln-nav-link">Open app</Link>
        </header>
      </div>
      <div className="ln-shell">
        <section className="ln-hero">
          <span className="ln-kicker"><ShieldCheck size={14} /> Every partnership disclosed. Every video product-tagged.</span>
          <h1 className="ln-h1">{headline}</h1>
          <p className="ln-sub">{sub}</p>
          <div className="ln-hero-cta"><LandingForm variant={variant} /></div>
        </section>
      </div>
      <section className="ln-section muted">
        <div className="ln-shell">
          <h2 className="ln-h2">The 30 seconds before you spend money</h2>
          <p className="ln-p">The photo looks great. The reviews look fake. You still don&apos;t know if it&apos;ll work for you. Getnayi is a feed where every video is about one product — made by real users, organized around your doubt.</p>
          <div className="ln-grid-3">
            {DOUBTS.map((d) => (
              <div key={d.title} className="ln-card">
                <d.icon size={20} className="ln-card-icon" />
                <h3>{d.title}</h3>
                <p>{d.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <div className="ln-shell">
        <section className="ln-section" style={{ borderTop: 0 }}>
          <h2 className="ln-h2">What a doubt-answering feed looks like</h2>
          <p className="ln-p" style={{ color: "var(--ln-ink-3)" }}>Demo previews — real creator videos at launch.</p>
          <div className="ln-demo-grid">
            {DEMO_VIDEOS.map((demo) => (
              <div key={demo.title} className="ln-demo">
                <div className="ln-demo-play"><span><Play size={18} style={{ marginLeft: 2, color: "var(--ln-ink)", fill: "currentColor" }} /></span></div>
                <span className="ln-demo-badge">Demo</span>
                <span className="ln-demo-badge right">{demo.duration}</span>
                <div className="ln-demo-meta"><p className="ln-demo-title">{demo.title}</p><p className="ln-demo-sub">{demo.tag} · {demo.budget}</p></div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="ln-section muted">
        <div className="ln-shell" style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))" }}>
          <div className="ln-card" style={{ padding: 20 }}>
            <h2 className="ln-h2">For creators</h2>
            <p className="ln-p">Your reviews deserve to earn. Every video becomes a permanent shoppable card — viewers watch, tap, buy, you earn. No follower-count gate.</p>
            <Link href={signupHref} style={{ display: "inline-block", marginTop: 12, fontSize: 13, fontWeight: 700, color: "var(--ln-accent)" }}>Become a creator →</Link>
          </div>
          <div className="ln-card" style={{ padding: 20 }}>
            <h2 className="ln-h2">For brands</h2>
            <p className="ln-p">Reach shoppers at the exact moment they&apos;re deciding — real-usage video, disclosed placement, measurable click-through to your listing.</p>
            <Link href={signupHref} style={{ display: "inline-block", marginTop: 12, fontSize: 13, fontWeight: 700, color: "var(--ln-accent)" }}>Start a pilot →</Link>
          </div>
        </div>
      </section>
      <div className="ln-shell">
        <section className="ln-cta">
          <h2>Buy without doubt.</h2>
          <p>Join the waitlist and be first in when Getnayi opens. Dekho, phir kharido.</p>
          <div className="ln-cta-form"><LandingForm variant={variant} /></div>
        </section>
        <footer className="ln-footer">
          <span>Getnayi — India&apos;s pre-shopping stop.</span>
          <div style={{ display: "flex", gap: 16 }}><Link href="/login">Log in</Link><Link href={signupHref}>Sign up</Link></div>
        </footer>
      </div>
    </main>
  );
}
