"use client";

import { AppProvider } from "@/store";
import { ToastProvider } from "@/components/ui/Toast";
import { RecoveryInterceptor } from "@/components/auth/RecoveryInterceptor";
import { AppBoot } from "@/components/flow/AppBoot";
import { ConsentProvider } from "@/providers/consent-provider";
import { UnreadCountProvider } from "@/providers/unread-count-provider";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <ToastProvider>
        <RecoveryInterceptor />
        <AppBoot />
        <ConsentProvider>
          <UnreadCountProvider>{children}</UnreadCountProvider>
        </ConsentProvider>
      </ToastProvider>
    </AppProvider>
  );
}
