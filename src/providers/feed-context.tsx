"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AuthState = "LOADING" | "ANONYMOUS" | "AUTHENTICATED";

type FeedContextType = {
  authState: AuthState;
  userId: string | null;
};

const FeedContext = createContext<FeedContextType | null>(null);

export function FeedProvider({ children }: { children: React.ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>("LOADING");
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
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
  }, []);

  return <FeedContext.Provider value={{ authState, userId }}>{children}</FeedContext.Provider>;
}

export function useFeedAuth() {
  const ctx = useContext(FeedContext);
  if (!ctx) throw new Error("useFeedAuth must be used within FeedProvider");
  return ctx;
}
