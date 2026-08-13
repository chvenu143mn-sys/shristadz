"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { storageService, STORAGE_KEYS } from "@/services/storage";

type AppState = {
  onboarded: boolean;
  guest: boolean;
  signedIn: boolean;
  userName: string | null;
};

type AppContextValue = AppState & {
  completeOnboarding: () => void;
  signIn: (name: string) => void;
  continueAsGuest: () => void;
  signOut: () => void;
};
export type { AppContextValue };

const defaults: AppState = { onboarded: false, guest: false, signedIn: false, userName: null };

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
    queueMicrotask(() => setState(storageService.get(STORAGE_KEYS.appState, defaults)));
  }, []);

  const persist = (next: AppState) => {
    setState(next);
    storageService.set(STORAGE_KEYS.appState, next);
  };

  const completeOnboarding = () => persist({ ...state, onboarded: true });
  const signIn = (name: string) =>
    persist({ ...state, onboarded: true, signedIn: true, guest: false, userName: name });
  const continueAsGuest = () => persist({ ...state, onboarded: true, guest: true, signedIn: false });
  const signOut = () => persist({ ...defaults });

  return (
    <AppContext.Provider value={{ ...state, completeOnboarding, signIn, continueAsGuest, signOut }}>
      {children}
    </AppContext.Provider>
  );
}
