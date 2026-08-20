"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AuthState = "LOADING" | "ANONYMOUS" | "AUTHENTICATED";

type FeedContextType = {
  authState: AuthState;
  userId: string | null;
};

const FeedContext = createContext<FeedContextType | null>(null);

export function FeedProvider({
  children,
  initialUserId,
}: {
  children: React.ReactNode;
  initialUserId?: string | null;
}) {
  // Server-provided auth state is authoritative: session cookies are HttpOnly,
  // so the browser client cannot read them. Only fall back to a client
  // getUser() when no server state was provided.
  const [authState, setAuthState] = useState<AuthState>(
    initialUserId ? "AUTHENTICATED" : "ANONYMOUS"
  );
  const [userId, setUserId] = useState<string | null>(initialUserId ?? null);

  useEffect(() => {
    if (initialUserId) return;
    const supabase = createClient();

    // Initial check
    supabase.auth.getUser().then(({ data: { user }, error }) => {
      if (error || !user) {
        setAuthState("ANONYMOUS");
        setUserId(null);
      } else {
        setAuthState("AUTHENTICATED");
        setUserId(user.id);
      }
    });

    // Subscribe to changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setAuthState("AUTHENTICATED");
        setUserId(session.user.id);
      } else {
        setAuthState("ANONYMOUS");
        setUserId(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [initialUserId]);

  return <FeedContext.Provider value={{ authState, userId }}>{children}</FeedContext.Provider>;
}

export function useFeedAuth() {
  const ctx = useContext(FeedContext);
  if (!ctx) throw new Error("useFeedAuth must be used within FeedProvider");
  return ctx;
}
