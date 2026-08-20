import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

export const metadata: Metadata = {
  title: "Offline — Getnayi",
  description: "You are offline. Content will return when you reconnect.",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-6 py-16 text-center">
      <DiscoveryPath size={120} animate={false} />
      <div className="mt-8 flex flex-col items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface border border-line">
          <WifiOff size={20} strokeWidth={1.75} className="text-ink-3" aria-hidden="true" />
        </span>
        <h1 className="text-title text-ink">You are offline</h1>
        <p className="max-w-[320px] text-body text-ink-2">
          Videos need a connection. Check your network and your feed will continue where you left off.
        </p>
      </div>
      <div className="mt-8 flex flex-col gap-3 w-full max-w-md">
        <Link
          href="/feed"
          className="inline-flex h-12 w-full items-center justify-center rounded-rmd bg-accent px-6 text-label text-accent-ink transition-opacity hover:opacity-90"
        >
          Try again
        </Link>
        <Link
          href="/"
          className="inline-flex h-12 w-full items-center justify-center rounded-rmd bg-surface border border-line px-6 text-label text-ink transition-colors hover:bg-surface-2"
        >
          Go home
        </Link>
      </div>
      <p className="mt-10 text-micro text-ink-3">Getnayi keeps your place — saved and liked videos will sync when you reconnect.</p>
    </main>
  );
}
