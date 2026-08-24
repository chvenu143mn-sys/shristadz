"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type WaitlistFormProps = {
  variant: string;
};

export function WaitlistForm({ variant }: WaitlistFormProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "loading" || status === "done") return;
    setStatus("loading");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: "landing", variant }),
      });
      if (res.ok) {
        setStatus("done");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <div className="flex flex-col gap-2 rounded-rmd border border-line bg-surface p-5">
        <p className="text-title text-ink">You&apos;re on the list.</p>
        <p className="text-caption text-ink-2">
          We&apos;ll message you the moment Getnayi opens. Dekho, phir kharido.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <Input
            type="email"
            name="email"
            required
            placeholder="Your email"
            aria-label="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={status === "error" ? "Something went wrong — try again" : undefined}
          />
        </div>
        <Button type="submit" size="lg" loading={status === "loading"} className="sm:w-auto">
          Join the waitlist
        </Button>
      </div>
      <p className="text-micro text-ink-3">Free early access. No spam, ever.</p>
    </form>
  );
}
