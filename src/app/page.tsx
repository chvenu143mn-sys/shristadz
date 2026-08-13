import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Getnayi — Discover Products Through Video",
  description:
    "Discover products through short-form video reviews, tutorials, and demos from trusted creators and brands. Shop confidently with real demonstrations.",
};

const links = [
  { href: "/feed", label: "Watch Now" },
  { href: "/discover", label: "Discover" },
  { href: "/login", label: "Sign In" },
  { href: "/signup", label: "Create Account" },
];

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-bg flex flex-col items-center justify-center px-6">
      <section className="max-w-lg text-center space-y-8">
        <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-ink leading-tight">
          Discover Products
          <br />
          Through Video
        </h1>

        <p className="text-ink-2 text-lg leading-relaxed">
          Watch short-form reviews, tutorials, and demos from creators and
          brands. See products in action before you buy — shop confidently
          with real demonstrations.
        </p>

        <nav aria-label="Primary" className="flex flex-wrap items-center justify-center gap-3">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={
                link.href === "/feed"
                  ? "inline-flex items-center justify-center rounded-full bg-accent px-6 py-3 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent min-h-[44px]"
                  : "inline-flex items-center justify-center rounded-full border border-line px-6 py-3 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white min-h-[44px]"
              }
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </section>

      <footer className="mt-16 text-center text-ink-3 text-xs">
        &copy; {new Date().getFullYear()} Getnayi
      </footer>
    </main>
  );
}
