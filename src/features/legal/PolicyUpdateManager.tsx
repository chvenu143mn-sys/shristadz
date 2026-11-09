"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/lib/ui/Button";
import { useLegalStatus, type StatusPayload } from "@/providers/consent-provider";
import { partitionLegalDocs, shouldShowPreferences } from "./consent-gate";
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
  category?: string;
  createdAt: string;
};

const SEVERITY_LABEL: Record<string, string> = {
  MINOR: "Minor update",
  IMPORTANT: "Important update",
  MATERIAL: "Material change",
  CRITICAL: "Critical update",
};

function buildQueue(status: NonNullable<StatusPayload["status"]>): QueueItem[] {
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
      category: req.category,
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
  const legalStatus = useLegalStatus();
  const pathname = usePathname();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  // Versions the server has ruled it will never accept (superseded, not yet
  // effective, closed). Dropping from the queue alone loses that decision the
  // next time legalStatus is set, so the filter holds it off screen for the rest
  // of the session instead of letting a stale read put it back.
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set());
  const [blocking, setBlocking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<"offline" | "failed" | null>(null);
  const [closed, setClosed] = useState(false);

  const current = queue[0] ?? null;

  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (loading || closed || !current) return;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    rootRef.current?.querySelector<HTMLButtonElement>("[data-legal-primary]")?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, [loading, closed, current]);

  useEffect(() => {
    if (legalStatus === undefined) return;
    if (legalStatus.status) {
      // A user who never accepted any version of a document has nothing to be
      // "updated" from — reacceptance requirements and update notifications
      // only apply to users with a prior acceptance (server-enforced too, but
      // this keeps the UI honest if a stale payload arrives).
      const docs = legalStatus.status.documents ?? [];
      const firstTimeDocIds = new Set(
        docs.filter((d) => d.status === "NOT_ACCEPTED").map((d) => d.documentId)
      );
      setQueue(
        buildQueue(legalStatus.status).filter(
          (item) => !dropped.has(item.versionId) && !firstTimeDocIds.has(item.documentId)
        )
      );
      setBlocking(legalStatus.status.hasBlockingReacceptance);
    }
    setLoading(false);
  }, [legalStatus, dropped]);

  if (loading || closed || !current) return null;

  // Never stack this dialog on top of the consent dialog. When the consent
  // dialog is due (blocking first-time acceptances, or undecided tracking on
  // a configured analytics key) it owns the screen — update notices wait.
  const docs = legalStatus?.status?.documents ?? [];
  const { blockingContracts: blockingDocs } = partitionLegalDocs(docs);
  const consentShowing = shouldShowPreferences({
    armed: true,
    dismissed: false,
    pathname: pathname ?? "",
    analyticsEnabled: Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY),
    trackingDecided: true,
    blockingCount: blockingDocs.length,
    policyUpdatePending: Boolean(legalStatus?.status?.hasBlockingReacceptance),
    stateResolved: legalStatus !== undefined,
  });
  if (consentShowing) return null;

  const handleDismiss = () => {
    if (blocking) return;
    setClosed(true);
  };

  const handleAccept = async () => {
    if (!current) return;
    setAccepting(true);
    setError(null);
    setAcceptError(null);
    try {
      const endpoint = current.category === "NOTICE" ? "/api/legal/notice" : "/api/legal/accept";
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: current.documentId,
          versionId: current.versionId,
          source: "POPUP",
          acceptanceMethod: "BUTTON",
          requestId: crypto.randomUUID(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        if ((res.status === 409 || res.status === 403) && typeof body?.code === "string") {
          // The server has ruled this version unacceptable for good  -  the item
          // is stale, not broken, so drop it rather than offering a Retry that
          // can never succeed. The filtered status read rebuilds a correct queue.
          setDropped((prev) => new Set(prev).add(current.versionId));
          setQueue((q) => q.slice(1));
          return;
        }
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
      setAcceptError(navigator.onLine === false ? "offline" : "failed");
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
      ref={rootRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="legal-popup-title"
      aria-describedby="legal-popup-desc"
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
        <p id="legal-popup-desc" className="mt-1 text-caption text-ink-2">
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
          {acceptError && (
            <>
              <p role="alert" className="text-center text-caption text-error">
                {acceptError === "offline"
                  ? "You're offline - connect to the internet to accept and continue."
                  : "We couldn't save your acceptance. Your changes weren't recorded."}
              </p>
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                loading={accepting}
                onClick={handleAccept}
              >
                Retry
              </Button>
            </>
          )}
          <Button variant="primary" size="lg" fullWidth loading={accepting} onClick={handleAccept} data-legal-primary>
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
