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
  const menuRef = React.useRef<HTMLDivElement>(null);
  const openerRef = React.useRef<HTMLElement | null>(null);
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

  // role="menu" promises roving focus; give it one on open, then hand the
  // keyboard back to the trigger when the menu closes.
  React.useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      openerRef.current?.focus?.();
      openerRef.current = null;
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
      if (!keys.includes(e.key)) return;
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
      );
      if (items.length === 0) return;
      e.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? items.length - 1
            : e.key === "ArrowDown"
              ? (current + 1 + items.length) % items.length
              : (current - 1 + items.length) % items.length;
      items[next]?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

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
      onKeyDown={(e) => {
        // Shift+F10 / the dedicated ContextMenu key open the menu from the
        // keyboard; without it the actions are unreachable without a pointer.
        if (actions.length === 0 || open) return;
        if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
          e.preventDefault();
          const rect = wrapRef.current?.getBoundingClientRect();
          show(rect ? rect.left + rect.width / 2 : 0, rect ? rect.top + rect.height / 2 : 0);
        }
      }}
    >
      {children}
      {open ? (
        <div
          className="ntv-menu-backdrop"
          onClick={() => setOpen(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            className="ntv-menu absolute min-w-44 max-w-64 overflow-hidden"
            style={{
              left: Math.min(point.x, window.innerWidth - 260),
              top: Math.min(point.y, window.innerHeight - actions.length * 48 - 40),
              transformOrigin: `${point.x - Math.min(point.x, window.innerWidth - 260)}px ${point.y - Math.min(point.y, window.innerHeight - actions.length * 48 - 40)}px`,
            }}
          >
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => pick(a)}
                className="ntv-menu-item flex min-h-12 w-full items-center px-4 text-left text-sm font-medium"
                style={{ color: `var(--color-${a.destructive ? "error" : "ink"})`, background: "transparent", border: 0 }}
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
