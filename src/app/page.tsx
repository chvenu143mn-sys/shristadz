import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Play, ShieldCheck, Tag, Wallet, Sparkles } from "lucide-react";
import { WaitlistForm } from "@/components/landing/WaitlistForm";
import { ReferralCapture } from "@/components/landing/ReferralCapture";
import { ABGate } from "@/components/landing/ABGate";

export const metadata: Metadata = {
  title: "Dekho, phir kharido — watch before you buy",
  description:
    "Real people. Real products. Watch honest videos before you spend a rupee. Getnayi kills pre-purchase doubt — searchable by your skin type, budget, and concern.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Dekho, phir kharido — Getnayi",
    description:
      "Real people. Real products. Watch honest videos before you spend a rupee.",
    type: "website",
  },
};

const HEADLINES: Record<string, { headline: string; sub: string }> = {
  a: {
    headline: "Dekho. Phir kharido.",
    sub: "Real people. Real products. Watch honest videos before you spend a rupee.",
  },
  b: {
    headline: "Har doubt ka video jawab.",
    sub: "Every purchase doubt, answered by a real video. Skin type, budget, concern — filter and decide.",
  },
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
  {
    icon: Sparkles,
    title: "Skin like yours",
    body: "Filter reviews by skin type — oily, dry, combination. See the product on skin that actually matches yours.",
  },
  {
    icon: Wallet,
    title: "Budget like yours",
    body: "Under ₹300, under ₹500, under ₹1000. Every video is tagged with what it really costs.",
  },
  {
    icon: Tag,
    title: "Your exact doubt",
    body: "Will it suit me? Is it worth it? Is there a cheaper dupe? Search the doubt, get a video answer.",
  },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; ref?: string }>;
}) {
  const { v, ref } = await searchParams;
  const variant = v === "b" ? "b" : "a";
  const { headline, sub } = HEADLINES[variant];
  const signupHref = ref ? `/signup?ref=${encodeURIComponent(ref)}` : "/signup";

  return (
    <main className="min-h-[100dvh] bg-bg">
      <Suspense fallback={null}>
        <ReferralCapture />
        <ABGate />
      </Suspense>
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <span className="text-title text-ink">Getnayi</span>
        <Link href="/feed" className="text-label text-ink-2 hover:text-ink">
          Open app
        </Link>
      </header>

      <section className="mx-auto w-full max-w-3xl px-5 pb-14 pt-10 sm:pt-16">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-micro text-ink-2">
          <ShieldCheck size={14} className="text-accent" />
          Every partnership disclosed. Every video product-tagged.
        </p>
        <h1 className="text-displayLg text-ink sm:text-[40px] sm:leading-[1.1]">{headline}</h1>
        <p className="mt-4 max-w-xl text-body text-ink-2 sm:text-headline sm:font-normal sm:leading-relaxed">
          {sub}
        </p>
        <div className="mt-8">
          <WaitlistForm variant={variant} />
        </div>
      </section>

      <section className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-5xl px-5 py-12">
          <h2 className="text-headline text-ink">The 30 seconds before you spend money</h2>
          <p className="mt-2 max-w-2xl text-caption text-ink-2">
            The photo looks great. The reviews look fake. You still don&apos;t know if it&apos;ll work
            for you. Getnayi is a feed where every video is about one product — made by real users,
            organized around your doubt.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {DOUBTS.map((d) => (
              <div key={d.title} className="rounded-rmd border border-line bg-surface-2 p-5">
                <d.icon size={20} className="text-ink-2" />
                <h3 className="mt-3 text-headline text-ink">{d.title}</h3>
                <p className="mt-1.5 text-caption text-ink-2">{d.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-5 py-12">
        <h2 className="text-headline text-ink">What a doubt-answering feed looks like</h2>
        <p className="mt-2 text-caption text-ink-3">Demo previews — real creator videos at launch.</p>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {DEMO_VIDEOS.map((demo) => (
            <div
              key={demo.title}
              className="group relative aspect-[9/14] overflow-hidden rounded-rmd border border-line bg-surface-2"
            >
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-glass-fill backdrop-blur-[20px]">
                  <Play size={18} className="ml-0.5 text-ink" fill="currentColor" />
                </span>
              </div>
              <span className="absolute left-2 top-2 rounded-full bg-glass-fill px-2 py-0.5 text-micro text-ink backdrop-blur-[20px]">
                Demo
              </span>
              <span className="absolute right-2 top-2 rounded-full bg-glass-fill px-2 py-0.5 text-micro text-ink backdrop-blur-[20px]">
                {demo.duration}
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8">
                <p className="text-label text-ink">{demo.title}</p>
                <p className="mt-0.5 text-micro text-ink-3">
                  {demo.tag} · {demo.budget}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid w-full max-w-5xl gap-4 px-5 py-12 sm:grid-cols-2">
          <div className="rounded-rmd border border-line bg-surface-2 p-6">
            <h2 className="text-headline text-ink">For creators</h2>
            <p className="mt-2 text-caption text-ink-2">
              Your reviews deserve to earn. Every video becomes a permanent shoppable card — viewers
              watch, tap, buy, you earn. No follower-count gate.
            </p>
            <Link href={signupHref} className="mt-4 inline-block text-label text-accent hover:opacity-90">
              Become a creator
            </Link>
          </div>
          <div className="rounded-rmd border border-line bg-surface-2 p-6">
            <h2 className="text-headline text-ink">For brands</h2>
            <p className="mt-2 text-caption text-ink-2">
              Reach shoppers at the exact moment they&apos;re deciding — real-usage video, disclosed
              placement, measurable click-through to your listing.
            </p>
            <Link href={signupHref} className="mt-4 inline-block text-label text-accent hover:opacity-90">
              Start a pilot
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-3xl px-5 py-14 text-center">
        <h2 className="text-display text-ink">Buy without doubt.</h2>
        <p className="mx-auto mt-3 max-w-md text-caption text-ink-2">
          Join the waitlist and be first in when Getnayi opens. Dekho, phir kharido.
        </p>
        <div className="mx-auto mt-6 max-w-md text-left">
          <WaitlistForm variant={variant} />
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-3 px-5 py-6 sm:flex-row">
          <span className="text-micro text-ink-3">Getnayi — India&apos;s pre-shopping stop.</span>
          <div className="flex gap-5 text-micro text-ink-3">
            <Link href="/login" className="hover:text-ink-2">Log in</Link>
            <Link href={signupHref} className="hover:text-ink-2">Sign up</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
