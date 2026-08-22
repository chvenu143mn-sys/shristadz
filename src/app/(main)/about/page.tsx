import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About",
  description:
    "Getnayi is a video-first social commerce platform. Discover products through real reviews, tutorials, and demos from creators and brands.",
  alternates: { canonical: "/about" },
};

const FACTS: { label: string; body: string }[] = [
  { label: "Video first", body: "Every product is shown in real footage — worn, used, and demonstrated — never staged studio photos." },
  { label: "Honest by default", body: "Products carry disclosure labels: self-purchased, affiliate link, or paid partnership. You always know what you're looking at." },
  { label: "Made for India", body: "Built for Indian shoppers and creators. Phase 1 links out to the stores you already trust." },
];

export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-[640px] px-6 pb-[env(safe-area-inset-bottom)] pt-[max(env(safe-area-inset-top),24px)]">
      <h1 className="text-title font-semibold text-ink">About Getnayi</h1>
      <p className="mt-3 text-body text-ink-2">
        Short-form video product discovery. Watch it, learn it, then shop it confidently.
      </p>
      <div className="mt-8 flex flex-col gap-4">
        {FACTS.map((f) => (
          <section key={f.label} className="rounded-rmd border border-line bg-surface p-5">
            <h2 className="text-body font-semibold text-ink">{f.label}</h2>
            <p className="mt-2 text-body text-ink-3">{f.body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
