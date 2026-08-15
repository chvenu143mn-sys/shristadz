"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";

type ConsentRow = {
  purpose: string;
  status: string;
  granted_at: string | null;
  withdrawn_at: string | null;
};

const CONSENT_LABELS: Record<string, { label: string; description: string }> = {
  MARKETING_EMAIL: {
    label: "Marketing email",
    description: "Promotional offers and updates by email",
  },
  MARKETING_SMS: {
    label: "Marketing SMS",
    description: "Text messages about offers and promotions",
  },
  MARKETING_PUSH: {
    label: "Marketing push",
    description: "Push notifications about offers and promotions",
  },
  PERSONALIZED_RECOMMENDATIONS: {
    label: "Personalized recommendations",
    description: "Customize your feed and product suggestions",
  },
  ANALYTICS: {
    label: "Analytics",
    description: "Help Getnayi understand how the app is used",
  },
  OPTIONAL_TRACKING: {
    label: "Optional tracking",
    description: "Cross-site tracking for measurement",
  },
  OTHER: {
    label: "Other",
    description: "Additional purposes",
  },
};

export default function ConsentPage() {
  const { toast } = useToast();
  const [consents, setConsents] = useState<ConsentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/legal/consent");
      if (res.status === 401) {
        setConsents([]);
        return;
      }
      const json = await res.json();
      setConsents(Array.isArray(json.data) ? json.data : []);
    } catch {
      setConsents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initial = async () => {
      try {
        const res = await fetch("/api/legal/consent");
        if (active) {
          if (res.status === 401) {
            setConsents([]);
          } else {
            const json = await res.json();
            setConsents(Array.isArray(json.data) ? json.data : []);
          }
        }
      } catch {
        if (active) setConsents([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    initial();
    return () => {
      active = false;
    };
  }, []);

  const granted = consents.filter((c) => c.status === "GRANTED");
  const withdrawn = consents.filter((c) => c.status === "WITHDRAWN");

  const withdraw = async (purpose: string) => {
    setWithdrawing(purpose);
    try {
      const res = await fetch("/api/legal/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose }),
      });
      if (!res.ok) {
        toast("Could not withdraw consent. Try again.");
        return;
      }
      toast("Consent withdrawn");
      await refresh();
    } catch {
      toast("Could not withdraw consent. Try again.");
    } finally {
      setWithdrawing(null);
    }
  };

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-header border-b border-line bg-bg"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex items-center gap-1 px-2 pb-3 pt-3">
          <a
            href="/settings/legal"
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:bg-surface-2"
          >
            <ChevronRight size={22} strokeWidth={2} className="rotate-180" />
          </a>
          <h1 className="text-title font-bold tracking-tight">Privacy &amp; consent</h1>
        </div>
      </header>

      <div className="pb-8">
        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Active consent</h2>
          {loading ? (
            <p className="px-4 py-3 text-caption text-ink-3">Loading…</p>
          ) : granted.length === 0 ? (
            <div className="mx-4 rounded-rmd border border-line bg-surface px-4 py-5">
              <p className="text-body text-ink">No active consents</p>
              <p className="mt-1 text-caption text-ink-3">
                You have not granted any optional data uses. Core features and required legal
                agreements are unaffected.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line border-y border-line bg-surface">
              {granted.map((c) => {
                const meta = CONSENT_LABELS[c.purpose] ?? {
                  label: c.purpose,
                  description: "Consent for " + c.purpose,
                };
                return (
                  <li key={c.purpose} className="flex items-start gap-4 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-body text-ink">{meta.label}</p>
                      <p className="mt-0.5 text-caption text-ink-3">{meta.description}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={withdrawing === c.purpose}
                      onClick={() => withdraw(c.purpose)}
                    >
                      {withdrawing === c.purpose ? "Withdrawing…" : "Withdraw"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {withdrawn.length > 0 && (
          <section className="pt-6">
            <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Withdrawn</h2>
            <ul className="divide-y divide-line border-y border-line bg-surface">
              {withdrawn.map((c) => (
                <li key={c.purpose} className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-body text-ink-3">
                    {CONSENT_LABELS[c.purpose]?.label ?? c.purpose}
                  </span>
                  <span className="text-micro text-ink-3">Withdrawn</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="px-4 pt-6 text-caption text-ink-3">
          Withdrawing consent stops the related data use going forward. It does not affect how
          Getnayi processes data before your withdrawal.
        </p>
      </div>
    </main>
  );
}
