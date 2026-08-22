import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Getnayi team — support, business, and privacy requests.",
  alternates: { canonical: "/contact" },
};

const CHANNELS: { label: string; email: string; note: string }[] = [
  { label: "Support", email: "support@getnayi.com", note: "Account help, bugs, playback issues." },
  { label: "Business", email: "business@getnayi.com", note: "Brand partnerships and creator programs." },
  { label: "Privacy", email: "privacy@getnayi.com", note: "Data export and erasure requests." },
];

export default function ContactPage() {
  return (
    <main className="mx-auto w-full max-w-[640px] px-6 pb-[env(safe-area-inset-bottom)] pt-[max(env(safe-area-inset-top),24px)]">
      <h1 className="text-title font-semibold text-ink">Contact us</h1>
      <p className="mt-3 text-body text-ink-2">Real humans, usually within two working days.</p>
      <div className="mt-8 flex flex-col gap-4">
        {CHANNELS.map((c) => (
          <section key={c.email} className="rounded-rmd border border-line bg-surface p-5">
            <h2 className="text-body font-semibold text-ink">{c.label}</h2>
            <a
              href={`mailto:${c.email}`}
              className="mt-1 block text-body font-medium text-accent transition-opacity hover:opacity-80"
            >
              {c.email}
            </a>
            <p className="mt-2 text-body text-ink-3">{c.note}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
