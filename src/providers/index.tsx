"use client";

import { AppProvider } from "@/store";
import { ToastProvider } from "@/components/ui/Toast";
import { RecoveryInterceptor } from "@/components/auth/RecoveryInterceptor";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <ToastProvider>
        <RecoveryInterceptor />
        {children}
      </ToastProvider>
    </AppProvider>
  );
}
