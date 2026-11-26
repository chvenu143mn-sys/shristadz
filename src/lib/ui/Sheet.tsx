"use client";

import * as React from "react";
import { cn } from "@/utils/cn";
import { haptics } from "@/lib/haptics";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";

type SheetProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showHandle?: boolean;
  title?: string;
  children?: React.ReactNode;
  className?: string;
};

const DISMISS_PX = 96;
const DISMISS_VELOCITY = 0.5;

/** Bottom sheet on the browser's native top layer: focus trap, Escape and
 *  backdrop dismissal come from <dialog>; drag physics and haptics stay ours. */
const Sheet = React.forwardRef<HTMLDialogElement, SheetProps>(
  ({ open, onOpenChange, showHandle = true, children, title = "Sheet", className }, ref) => {
    const dialogRef = React.useRef<HTMLDialogElement | null>(null);
    const [dragY, setDragY] = React.useState(0);
    const dragStartRef = React.useRef<number | null>(null);
    const lastRef = React.useRef<{ y: number; t: number } | null>(null);
    const velocityRef = React.useRef(0);
    const triggerRef = React.useRef<HTMLElement | null>(null);

    useKeyboardInset();

    React.useEffect(() => {
      const node = dialogRef.current;
      if (!node) return;
      if (open && !node.open) {
        triggerRef.current = document.activeElement as HTMLElement;
        node.showModal();
        haptics.sheetOpen();
      } else if (!open && node.open) {
        node.close();
        const t = triggerRef.current;
        triggerRef.current = null;
        requestAnimationFrame(() => t?.focus());
      }
    }, [open]);

    const close = React.useCallback(() => {
      haptics.sheetClose();
      onOpenChange?.(false);
    }, [onOpenChange]);

    const onHandlePointerDown = (e: React.PointerEvent) => {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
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
      if (last) velocityRef.current = (e.clientY - last.y) / Math.max(1, now - last.t);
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
      <dialog
        ref={(node) => {
          dialogRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        aria-label={title}
        className={cn("ui-sheet-panel", className)}
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          paddingBottom: "calc(env(safe-area-inset-bottom) + var(--kb-h, 0px))",
        }}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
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
      </dialog>
    );
  }
);
Sheet.displayName = "Sheet";

export { Sheet };
