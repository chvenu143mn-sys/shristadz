"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

export default function NotFound() {
  const router = useRouter();

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-bg px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-center">
      <p className="text-display text-ink" aria-hidden="true">
        404
      </p>
      <h1 className="text-title text-ink">Page not found</h1>
      <p className="max-w-[280px] text-body text-ink-3">
        The page you&apos;re looking for doesn&apos;t exist or has been moved
      </p>
      <Button
        variant="primary"
        size="md"
        onClick={() => router.push("/")}
        aria-label="Go to home page"
        className="mt-3"
      >
        Go home
      </Button>
      <button
        type="button"
        onClick={() => router.back()}
        className="mt-1 text-body text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
      >
        Go back
      </button>
      <nav aria-label="Footer" className="mt-6 flex items-center gap-5 text-micro text-ink-3">
        <Link href="/about" className="transition-colors duration-state ease-calm hover:text-ink">
          About
        </Link>
        <Link href="/contact" className="transition-colors duration-state ease-calm hover:text-ink">
          Contact
        </Link>
        <Link href="/privacy" className="transition-colors duration-state ease-calm hover:text-ink">
          Privacy
        </Link>
      </nav>
    </main>
  );
}
