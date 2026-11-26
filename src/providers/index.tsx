"use client";

import { AppProvider } from "@/store";
import { ToastProvider } from "@/lib/ui/Toast";
import { RecoveryInterceptor } from "@/components/auth/RecoveryInterceptor";
import { AppBoot } from "@/components/flow/AppBoot";
import { ConsentProvider } from "@/providers/consent-provider";
import { UnreadCountProvider } from "@/providers/unread-count-provider";
import { SearchHotkey } from "@/components/ui/SearchHotkey";
import { NotificationBell } from "@/components/notifications/NotificationBell";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <ToastProvider>
        <SearchHotkey />
        <RecoveryInterceptor />
        <AppBoot />
        <ConsentProvider>
          <UnreadCountProvider>
            {children}
            <NotificationBell />
          </UnreadCountProvider>
        </ConsentProvider>
      </ToastProvider>
    </AppProvider>
  );
}
