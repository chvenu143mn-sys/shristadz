"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { storageService, STORAGE_KEYS } from "@/services/storage";

/**
 * Local UI state ONLY.
 *
 * This store deliberately does NOT track onboarding completion. That used to be
 * an `onboarded` flag in localStorage, which made required onboarding both
 * skippable (nothing server-side enforced it) and unreliable (a fresh browser
 * made an onboarded user redo it). Onboarding, creator status, plan and quota
 * are owned by the server  -  see src/lib/flow/state.ts and src/lib/flow/server.ts.
 */
type AppState = {
  guest: boolean;
  signedIn: boolean;
  userName: string | null;
};

type AppContextValue = AppState & {
  signIn: (name: string) => void;
  continueAsGuest: () => void;
  signOut: () => void;
};
export type { AppContextValue };

const defaults: AppState = { guest: false, signedIn: false, userName: null };

const AppContext = createContext<AppContextValue | null>(null);
export { AppContext };

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within <AppProvider>");
  return ctx;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(defaults);

  useEffect(() => {
    queueMicrotask(() => {
      const stored = storageService.get<Partial<AppState>>(STORAGE_KEYS.appState, defaults);
      setState({
        guest: stored.guest === true,
        signedIn: stored.signedIn === true,
        userName: stored.userName ?? null,
      });
    });
  }, []);

  const persist = useCallback((next: AppState) => {
    setState(next);
    storageService.set(STORAGE_KEYS.appState, next);
  }, []);

  const signIn = useCallback(
    (name: string) => persist({ ...state, signedIn: true, guest: false, userName: name }),
    [persist, state]
  );
  const continueAsGuest = useCallback(
    () => persist({ ...state, guest: true, signedIn: false }),
    [persist, state]
  );
  const signOut = useCallback(() => persist({ ...defaults }), [persist]);

  const value = useMemo(
    () => ({ ...state, signIn, continueAsGuest, signOut }),
    [state, signIn, continueAsGuest, signOut]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}
