"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLegalStatus } from "@/providers/consent-provider";
import { isHiddenConsentPage } from "./consent-gate";

export function DeclinedContractBanner() {
  const legalStatus = useLegalStatus();
  const pathname = usePathname();
  const declined = Boolean(legalStatus?.status?.hasDeclinedRequiredContract);
  if (!declined) return null;
  if (isHiddenConsentPage(pathname ?? "")) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-header flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5"
    >
      <p className="text-caption text-ink-2">
        You declined a required policy. Some services stay limited until you review it — you can change your mind any time.
      </p>
      <div className="flex items-center gap-3">
        <Link href="/settings/legal/consent" className="text-label font-medium text-ink underline underline-offset-2">
          Review policies
        </Link>
        <Link href="/settings/account" className="text-label font-medium text-ink-3 underline underline-offset-2">
          Account settings
        </Link>
      </div>
    </div>
  );
}
