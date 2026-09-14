"use client";

import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/utils/cn";

type SheetProps = React.ComponentPropsWithoutRef<typeof SheetPrimitive.Root> & {
  showHandle?: boolean;
  title?: string; // accessible name for the dialog; falls back to an invisible default
};

const Sheet = React.forwardRef<HTMLDivElement, SheetProps>(
  ({ open, onOpenChange, showHandle = true, children, title = "Sheet", ...props }, ref) => {
    const [dragY, setDragY] = React.useState(0);
    const dragStartRef = React.useRef<number | null>(null);
    const triggerRef = React.useRef<HTMLElement | null>(null);

    // Capture the element that had focus before open so we can restore it on
    // close (Radix Content would restore the trigger automatically if it were
    // inside Root; our trigger lives outside, so we manage it here).
    React.useEffect(() => {
      if (open) {
        triggerRef.current = document.activeElement as HTMLElement;
      } else if (triggerRef.current) {
        // Restore focus to the trigger after close.
        const t = triggerRef.current;
        triggerRef.current = null;
        requestAnimationFrame(() => t?.focus());
      }
    }, [open]);

    React.useEffect(() => {
      if (!open) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") onOpenChange?.(false);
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

    const onHandlePointerDown = (e: React.PointerEvent) => {
      if (reducedMotion) return;
      dragStartRef.current = e.clientY;
      setDragY(0);
    };

    const onHandlePointerMove = (e: React.PointerEvent) => {
      if (dragStartRef.current == null) return;
      const dy = e.clientY - dragStartRef.current;
      setDragY(Math.max(0, dy));
    };

    const onHandlePointerUp = () => {
      if (dragStartRef.current == null) return;
      const ended = dragY > 96;
      dragStartRef.current = null;
      setDragY(0);
      if (ended) onOpenChange?.(false);
    };

    return (
      <SheetPrimitive.Root open={open} onOpenChange={onOpenChange} {...props}>
        {open ? (
          <SheetPrimitive.Portal>
            <SheetPrimitive.Overlay className="ui-sheet-overlay" onClick={() => onOpenChange?.(false)} />
            <SheetPrimitive.Content
              ref={(node) => {
                if (typeof ref === "function") ref(node);
                else if (ref) ref.current = node;
              }}
              aria-modal
              aria-labelledby={undefined as unknown as string}
              className={cn("ui-sheet-panel no-scrollbar", dragY > 0 ? "" : "animate-slide-up")}
              style={{ transform: dragY > 0 ? `translateY(${dragY}px)` : undefined }}
              onOpenAutoFocus={(e) => {
                // Focus the first focusable control inside the sheet (or the
                // panel itself) instead of the close button / back button.
                const node = e.currentTarget as HTMLElement;
                const target =
                  node.querySelector<HTMLElement>(
                    "[data-autofocus], button:not([aria-disabled='true']), input, select, textarea, [tabindex]:not([tabindex='-1'])"
                  ) ?? node;
                target.focus({ preventScroll: true });
                e.preventDefault();
              }}
            >
              {/* Radix needs an accessible name; inject a visually hidden one
                  so sheets without a visible h2 still announce sensibly. */}
              <SheetPrimitive.Title className="ui-visually-hidden">{title}</SheetPrimitive.Title>
              {showHandle && (
                <div
                  data-handle
                  onPointerDown={onHandlePointerDown}
                  onPointerMove={onHandlePointerMove}
                  onPointerUp={onHandlePointerUp}
                  onPointerLeave={onHandlePointerUp}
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
