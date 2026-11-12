"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileQuestion } from "lucide-react";
import { Button } from "@/lib/ui/Button";
import "@/features/legal/legal.css";

export default function NotFound() {
  const router = useRouter();
  return (
    <main className="lg-root" style={{ display: "flex", minHeight: "100dvh", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: "24px 24px calc(24px + env(safe-area-inset-bottom))", textAlign: "center" }}>
      <FileQuestion size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
      <p aria-hidden="true" style={{ margin: 0, fontSize: 48, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--lg-ink)" }}>
        404
      </p>
      <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--lg-ink)" }}>Page not found</h1>
      <p style={{ margin: 0, maxWidth: 280, fontSize: 14, lineHeight: "20px", color: "var(--lg-ink-3)" }}>
        The page you&apos;re looking for doesn&apos;t exist or has been moved
      </p>
      <Button variant="primary" size="md" onClick={() => router.push("/")} aria-label="Go to home page" style={{ marginTop: 12 }}>
        Go home
      </Button>
      <button type="button" onClick={() => router.back()} style={{ marginTop: 4, border: 0, background: "transparent", fontSize: 14, color: "var(--lg-ink-2)", cursor: "pointer", minHeight: 44, padding: "12px 16px" }}>
        Go back
      </button>
      <nav aria-label="Footer" style={{ marginTop: 24, display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--lg-ink-3)" }}>
        <Link href="/about" style={{ color: "inherit", textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center", padding: "14px 6px" }}>About</Link>
        <Link href="/contact" style={{ color: "inherit", textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center", padding: "14px 6px" }}>Contact</Link>
        <Link href="/privacy" style={{ color: "inherit", textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center", padding: "14px 6px" }}>Privacy</Link>
      </nav>
    </main>
  );
}
