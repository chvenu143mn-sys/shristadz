"use client"

import * as React from "react"
import * as SheetPrimitive from "@radix-ui/react-dialog"

type SheetProps = React.ComponentPropsWithoutRef<typeof SheetPrimitive.Root> & {
  showHandle?: boolean;
};

const Sheet = React.forwardRef<HTMLDivElement, SheetProps>(
  ({ open, onOpenChange, showHandle = true, children, ...props }, ref) => {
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

    return (
      <SheetPrimitive.Root open={open} onOpenChange={onOpenChange} {...props}>
        {open ? (
          <SheetPrimitive.Portal>
            <div
              className="fixed inset-0 z-overlay bg-black/60 animate-fade-in"
              onClick={() => onOpenChange?.(false)}
              aria-hidden
            />
            <div
              ref={ref}
              className="fixed inset-x-0 bottom-0 z-sheet flex max-h-[85dvh] flex-col overflow-y-auto no-scrollbar rounded-t-rlg border-t border-line bg-surface shadow-sheet animate-slide-up pb-[env(safe-area-inset-bottom)]"
            >
              {showHandle && (
                <div className="mx-auto mt-2.5 mb-1 h-1 w-9 shrink-0 rounded-full bg-surface-2" aria-hidden />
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