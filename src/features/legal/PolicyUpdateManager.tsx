"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import type {
  LegalPendingRequirement,
  LegalPendingNotification,
} from "@/lib/legal";

type QueueItem = {
  key: string;
  kind: "reacceptance" | "notification";
  requirement?: LegalPendingRequirement;
  notification?: LegalPendingNotification;
  documentId: string;
  versionId: string;
  slug: string;
  title: string;
  version: string;
  changeSeverity: string;
  createdAt: string;
};

type StatusResponse = {
  status: {
    pendingRequirements: LegalPendingRequirement[];
    pendingNotifications: LegalPendingNotification[];
    hasBlockingReacceptance: boolean;
  } | null;
};

const SEVERITY_LABEL: Record<string, string> = {
  MINOR: "Minor update",
  IMPORTANT: "Important update",
  MATERIAL: "Material change",
  CRITICAL: "Critical update",
};

function buildQueue(status: NonNullable<StatusResponse["status"]>): QueueItem[] {
  const items: QueueItem[] = [];
  for (const req of status.pendingRequirements ?? []) {
    items.push({
      key: `req-${req.id}`,
      kind: "reacceptance",
      requirement: req,
      documentId: req.documentId,
      versionId: req.versionId,
      slug: req.slug,
      title: req.title,
      version: req.version,
      changeSeverity: req.changeSeverity,
      createdAt: req.createdAt,
    });
  }
  for (const n of status.pendingNotifications ?? []) {
    items.push({
      key: `notif-${n.id}`,
      kind: "notification",
      notification: n,
      documentId: n.documentId,
      versionId: n.versionId,
      slug: n.slug,
      title: n.title,
      version: "",
      changeSeverity: "",
      createdAt: n.createdAt,
    });
  }
  return items;
}

export function PolicyUpdateManager() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [blocking, setBlocking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const checked = useRef(false);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;

    const hasSessionCookie = document.cookie.split(";").some((c) => {
      const name = c.trim().split("=")[0];
      return name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(name);
    });
    if (!hasSessionCookie) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/legal/status", { credentials: "include" });
        if (res.status === 401) {
          if (!cancelled) setLoading(false);
          return;
        }
        if (!res.ok) {
          if (!cancelled) setLoading(false);
          return;
        }
        const data = (await res.json()) as StatusResponse;
        if (cancelled) return;
        if (data.status) {
          const items = buildQueue(data.status);
          setQueue(items);
          setBlocking(data.status.hasBlockingReacceptance);
        }
      } catch {
        if (!cancelled) setLoading(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || closed || !current) return null;

  const handleDismiss = () => {
    if (blocking) return;
    setClosed(true);
  };

  const handleAccept = async () => {
    if (!current) return;
    setAccepting(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/accept", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: current.documentId,
          versionId: current.versionId,
          source: "POPUP",
          acceptanceMethod: "BUTTON",
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error ?? "Could not record your acceptance");
      }
      setQueue((q) => q.slice(1));
      if (current.kind === "notification") {
        // Acknowledge in-app notification after showing its content.
        await fetch("/api/legal/acknowledge", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId: current.notification?.id }),
        }).catch(() => null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setAccepting(false);
    }
  };

  const severity =
    current.kind === "reacceptance"
      ? SEVERITY_LABEL[current.changeSeverity] ?? "Update"
      : "Update";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="legal-popup-title"
      className="fixed inset-0 z-critical flex items-end justify-center sm:items-center"
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-black/70 animate-fade-in"
        onClick={handleDismiss}
      />
      <div className="relative mx-3 mb-3 w-full max-w-[480px] rounded-rmd border border-line bg-surface p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-sheet animate-slide-up sm:mb-0">
        <p className="text-micro font-medium text-ink-3">{severity}</p>
        <h2 id="legal-popup-title" className="mt-1 text-title font-bold tracking-tight text-ink">
          {current.title}
        </h2>
        <p className="mt-1 text-caption text-ink-2">
          {current.kind === "reacceptance"
            ? `We updated our ${current.title}. Review the changes to keep using Getnayi.`
            : `We updated our ${current.title}.`}
        </p>

        <div className="mt-4 max-h-[30dvh] overflow-y-auto rounded-rmd border border-line bg-bg p-4">
          <p className="text-caption text-ink-2">
            Open the full document to review what changed.
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <Link
            href={`/legal/${current.slug}`}
            className="text-center text-label font-medium text-ink-2 underline underline-offset-2"
          >
            Read full {current.title}
          </Link>
          {error && (
            <p role="alert" className="text-center text-caption text-error">
              {error}
            </p>
          )}
          <Button variant="primary" size="lg" fullWidth loading={accepting} onClick={handleAccept}>
            {current.kind === "reacceptance" ? "I understand and accept" : "Got it"}
          </Button>
        </div>

        {!blocking && current.kind === "notification" && (
          <button
            type="button"
            onClick={handleDismiss}
            className="mt-3 w-full text-center text-caption text-ink-3 transition-colors duration-state ease-calm hover:text-ink"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
