"use client";

import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

type SheetProps = React.ComponentPropsWithoutRef<typeof SheetPrimitive.Root> & {
  showHandle?: boolean;
};

const Sheet = React.forwardRef<HTMLDivElement, SheetProps>(
  ({ open, onOpenChange, showHandle = true, children, ...props }, ref) => {
    const [dragY, setDragY] = React.useState(0);
    const dragStartRef = React.useRef<number | null>(null);
    const panelRef = React.useRef<HTMLDivElement | null>(null);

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
            <div className="ui-sheet-overlay" onClick={() => onOpenChange?.(false)} aria-hidden />
            <div
              ref={(node) => {
                panelRef.current = node;
                if (typeof ref === "function") ref(node);
                else if (ref) ref.current = node;
              }}
              className={cn("ui-sheet-panel no-scrollbar", dragY > 0 ? "" : "animate-slide-up")}
              style={{ transform: dragY > 0 ? `translateY(${dragY}px)` : undefined }}
            >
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
            </div>
          </SheetPrimitive.Portal>
        ) : null}
      </SheetPrimitive.Root>
    );
  }
);
Sheet.displayName = SheetPrimitive.Root.displayName;

export { Sheet }
