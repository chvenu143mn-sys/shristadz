"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, AlertCircle, Info } from "lucide-react";
import { haptics } from "@/lib/haptics";
import { colors } from "@/design-system";
import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import "@/features/native/native.css";

type ToastVariant = "success" | "error" | "info";

type Toast = { id: number; message: string; variant: ToastVariant };

type ToastContextValue = {
  toast: (message: string, variant?: ToastVariant) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within <ToastProvider>");
  return ctx;
}

/** Context may be absent in isolated hook unit tests  -  never throws. */
export function useOptionalToast() {
  return useContext(ToastContext);
}

const VARIANT_ICON: Record<ToastVariant, typeof Check> = {
  success: Check,
  error: AlertCircle,
  info: Info,
};

const VARIANT_COLOR: Record<ToastVariant, string> = {
  success: colors.success,
  error: colors.error,
  info: colors.verified,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = "success") => {
      const id = ++counter.current;
      if (variant === "error") haptics.error();
      else haptics.success();
      setToasts((prev) => [...prev, { id, message, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, variant === "error" ? 3500 : 2200);
    },
    []
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="ui-toast-wrap" role="status" aria-live="polite">
        {toasts.map((t) => {
          return (
            <SwipeableToast
              key={t.id}
              message={t.message}
              variant={t.variant}
              onDismiss={() => dismiss(t.id)}
            />
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

function SwipeableToast({
  message,
  variant,
  onDismiss,
}: {
  message: string;
  variant: ToastVariant;
  onDismiss: () => void;
}) {
  const Icon = VARIANT_ICON[variant];
  const startX = useRef<number | null>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [exiting, setExiting] = useState(false);

  const startExit = useCallback(() => {
    setExiting(true);
    setTimeout(() => onDismiss(), 200);
  }, [onDismiss]);

  return (
    <div
      className={cn("ui-toast ntv-toast-swipe ntv-pressable-sm", exiting ? "ui-toast-exit" : "ui-toast-enter")}
      role="button"
      tabIndex={0}
      aria-label={`Dismiss notification: ${message}`}
      onClick={startExit}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
          e.preventDefault();
          startExit();
        }
      }}
      style={{
        cursor: "pointer",
        transform: offsetX !== 0 ? `translateX(${offsetX}px)` : undefined,
        opacity: Math.abs(offsetX) > 96 ? 0 : 1,
      }}
      onTouchStart={(e) => {
        startX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchMove={(e) => {
        if (startX.current == null) return;
        const dx = (e.touches[0]?.clientX ?? 0) - startX.current;
        setOffsetX(dx);
      }}
      onTouchEnd={() => {
        if (Math.abs(offsetX) > 72) {
          haptics.dismiss();
          startExit();
        }
        startX.current = null;
        setOffsetX(0);
      }}
    >
      <Icon size={16} strokeWidth={2} style={{ color: VARIANT_COLOR[variant], flex: "none" } as React.CSSProperties} />
      <span style={{ fontSize: 13, color: colors.ink }}>{message}</span>
    </div>
  );
}
