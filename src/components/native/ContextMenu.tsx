"use client";

import * as React from "react";
import { cn } from "@/utils/cn";
import { haptic } from "@/lib/haptics";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import "@/features/native/native.css";

export type ContextAction = {
  label: string;
  destructive?: boolean;
  onSelect: () => void;
};

type ContextMenuProps = {
  actions: ContextAction[];
  children: React.ReactNode;
  label: string;
  className?: string;
};

const LONG_PRESS_MS = 450;

export function ContextMenu({ actions, children, label, className }: ContextMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [point, setPoint] = React.useState({ x: 0, y: 0 });
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const show = (x: number, y: number) => {
    if (actions.length === 0) return;
    haptic("medium");
    setPoint({ x, y });
    setOpen(true);
  };

  React.useEffect(() => clear, []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open ]);

  const begin = (x: number, y: number) => {
    clear();
    timer.current = setTimeout(() => show(x, y), reduced ? LONG_PRESS_MS * 2 : LONG_PRESS_MS);
  };

  const pick = (a: ContextAction) => {
    haptic("selection");
    setOpen(false);
    a.onSelect();
  };

  return (
    <div
      ref={wrapRef}
      className={cn("relative", className)}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) begin(t.clientX, t.clientY);
      }}
      onTouchMove={clear}
      onTouchEnd={clear}
      onTouchCancel={clear}
      onContextMenu={(e) => {
        if (actions.length === 0) return;
        e.preventDefault();
        show(e.clientX, e.clientY);
      }}
    >
      {children}
      {open ? (
        <div
          className="fixed inset-0"
          style={{ zIndex: 60 }}
          onClick={() => setOpen(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div
            role="menu"
            aria-label={label}
            className="ntv-menu absolute min-w-44 max-w-64 overflow-hidden"
            style={{
              left: Math.min(point.x, window.innerWidth - 260),
              top: Math.min(point.y, window.innerHeight - actions.length * 48 - 40),
            }}
          >
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                role="menuitem"
                onClick={() => pick(a)}
                className="ntv-menu-item flex min-h-12 w-full items-center px-4 text-left text-sm font-medium"
                style={{ color: a.destructive ? "#E5484D" : "#FFFFFF", background: "transparent", border: 0 }}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
