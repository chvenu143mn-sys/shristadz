"use client";

import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/utils/cn";
import { haptics } from "@/lib/haptics";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import "@/features/native/native.css";

type SheetProps = React.ComponentPropsWithoutRef<typeof SheetPrimitive.Root> & {
  showHandle?: boolean;
  title?: string;
};

const DISMISS_PX = 96;
const DISMISS_VELOCITY = 0.5;

const Sheet = React.forwardRef<HTMLDivElement, SheetProps>(
  ({ open, onOpenChange, showHandle = true, children, title = "Sheet", ...props }, ref) => {
    const [dragY, setDragY] = React.useState(0);
    const dragStartRef = React.useRef<number | null>(null);
    const lastRef = React.useRef<{ y: number; t: number } | null>(null);
    const velocityRef = React.useRef(0);
    const triggerRef = React.useRef<HTMLElement | null>(null);

    useKeyboardInset();

    React.useEffect(() => {
      if (open) {
        triggerRef.current = document.activeElement as HTMLElement;
        haptics.sheetOpen();
      } else if (triggerRef.current) {
        const t = triggerRef.current;
        triggerRef.current = null;
        requestAnimationFrame(() => t?.focus());
      }
    }, [open]);

    React.useEffect(() => {
      if (!open) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          haptics.sheetClose();
          onOpenChange?.(false);
        }
      };
      window.addEventListener("keydown", onKey);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        window.removeEventListener("keydown", onKey);
        document.body.style.overflow = prevOverflow;
      };
    }, [open, onOpenChange]);

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const close = React.useCallback(() => {
      haptics.sheetClose();
      onOpenChange?.(false);
    }, [onOpenChange]);

    const onHandlePointerDown = (e: React.PointerEvent) => {
      if (reducedMotion) return;
      dragStartRef.current = e.clientY;
      lastRef.current = { y: e.clientY, t: performance.now() };
      velocityRef.current = 0;
      setDragY(0);
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    };

    const onHandlePointerMove = (e: React.PointerEvent) => {
      if (dragStartRef.current == null) return;
      const raw = e.clientY - dragStartRef.current;
      const now = performance.now();
      const last = lastRef.current;
      if (last) {
        const dt = Math.max(1, now - last.t);
        velocityRef.current = (e.clientY - last.y) / dt;
      }
      lastRef.current = { y: e.clientY, t: now };
      setDragY(raw < 0 ? raw * 0.25 : raw);
    };

    const onHandlePointerUp = () => {
      if (dragStartRef.current == null) return;
      const ended = dragY > DISMISS_PX || velocityRef.current > DISMISS_VELOCITY;
      dragStartRef.current = null;
      lastRef.current = null;
      velocityRef.current = 0;
      setDragY(0);
      if (ended) close();
      else haptics.select();
    };

    return (
      <SheetPrimitive.Root open={open} onOpenChange={onOpenChange} {...props}>
        {open ? (
          <SheetPrimitive.Portal>
            <SheetPrimitive.Overlay
              className="ui-sheet-overlay ntv-overlay-enter"
              onClick={close}
            />
            <SheetPrimitive.Content
              ref={(node) => {
                if (typeof ref === "function") ref(node);
                else if (ref) ref.current = node;
              }}
              aria-modal
              aria-labelledby={undefined as unknown as string}
              className={cn("ui-sheet-panel no-scrollbar ntv-material", dragY > 0 ? "" : "animate-slide-up")}
              style={{
                transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
                paddingBottom: "calc(env(safe-area-inset-bottom) + var(--kb-h, 0px))",
              }}
              onOpenAutoFocus={(e) => {
                const node = e.currentTarget as HTMLElement;
                const target =
                  node.querySelector<HTMLElement>(
                    "[data-autofocus], button:not([aria-disabled='true']), input, select, textarea, [tabindex]:not([tabindex='-1'])"
                  ) ?? node;
                target.focus({ preventScroll: true });
                e.preventDefault();
              }}
            >
              <SheetPrimitive.Title className="ui-visually-hidden">{title}</SheetPrimitive.Title>
              {showHandle && (
                <div
                  data-handle
                  onPointerDown={onHandlePointerDown}
                  onPointerMove={onHandlePointerMove}
                  onPointerUp={onHandlePointerUp}
                  onPointerCancel={onHandlePointerUp}
                  className="ui-sheet-handle"
                  aria-hidden
                />
              )}
              {children}
            </SheetPrimitive.Content>
          </SheetPrimitive.Portal>
        ) : null}
      </SheetPrimitive.Root>
    );
  }
);
Sheet.displayName = SheetPrimitive.Root.displayName;

export { Sheet };
