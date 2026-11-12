"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/lib/ui/Button";
import "@/features/legal/legal.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    console.error("[global-error]", error);
  }, [error]);
  return (
    <main className="lg-root" style={{ display: "flex", minHeight: "100dvh", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: "24px 24px calc(24px + env(safe-area-inset-bottom))", textAlign: "center" }}>
            <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" style={{ margin: 0 }} />
      <p aria-hidden="true" style={{ margin: 0, fontSize: 48, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--lg-ink)" }}>
        500
      </p>
      <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--lg-ink)" }}>Something went wrong</h1>
      <p style={{ margin: 0, maxWidth: 300, fontSize: 14, lineHeight: "20px", color: "var(--lg-ink-2)" }}>An unexpected error occurred. Please try again.</p>
      <Button variant="primary" size="md" onClick={() => reset()} aria-label="Try again" style={{ marginTop: 12 }}>
        Try again
      </Button>
      <button type="button" onClick={() => router.push("/")} style={{ marginTop: 4, border: 0, background: "transparent", fontSize: 14, color: "var(--lg-ink-2)", cursor: "pointer" }}>
        Go home
      </button>
    </main>
  );
}
