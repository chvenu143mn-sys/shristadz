"use client";

import { createContext, useContext } from "react";
import type { ConsentPurpose, ConsentState } from "@/lib/consent-client";

export type ConsentContextValue = {
  states: Record<ConsentPurpose, ConsentState>;
  /** Current published cookie/tracking policy version (null when none is live). */
  policyVersion: string | null;
  /** Banner action: decide both purposes at once. Returns true when persisted. */
  decide: (grant: boolean) => boolean;
  /** Single-purpose change (settings toggles). Returns true when persisted. */
  setPurpose: (purpose: ConsentPurpose, grant: boolean) => boolean;
  /** Apply a server-confirmed decision to the local store only (no re-POST). */
  syncLocal: (purpose: ConsentPurpose, grant: boolean, timestamp?: string) => boolean;
  /** Resolve whether pending server writes were confirmed (true when none pending). */
  awaitServerPersist: () => Promise<boolean>;
  /** Attempt a server write explicitly and report whether the server confirmed. */
  persistServer: (purpose: ConsentPurpose | ConsentPurpose[], grant: boolean) => Promise<boolean>;
};

export const ConsentContext = createContext<ConsentContextValue | null>(null);

export function useConsent(): ConsentContextValue {
  const ctx = useContext(ConsentContext);
  if (!ctx) throw new Error("useConsent must be used within ConsentProvider");
  return ctx;
}
