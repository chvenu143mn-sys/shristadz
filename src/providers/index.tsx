"use client";

import { AppProvider } from "@/store";
import { ToastProvider } from "@/components/ui/Toast";
import { RecoveryInterceptor } from "@/components/auth/RecoveryInterceptor";
import { AppBoot } from "@/components/flow/AppBoot";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <ToastProvider>
        <RecoveryInterceptor />
        <AppBoot />
        {children}
      </ToastProvider>
    </AppProvider>
  );
}
