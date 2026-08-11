"use client";

import { useContext } from "react";
import { AppContext } from "./app-store";

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppStore must be used within AppProvider");
  }
  return {
    signedIn: ctx.signedIn,
    guest: ctx.guest,
    userName: ctx.userName,
  };
}
