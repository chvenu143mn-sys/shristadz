"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { enqueueEvent } from "@/lib/batch-events";

export function CouponCopy({
  code,
  size = "md",
  className,
  videoId,
  productId,
}: {
  code: string;
  size?: "sm" | "md";
  className?: string;
  videoId?: string;
  productId?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { toast } = useToast();

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    let ok = false;
    try {
      await navigator.clipboard.writeText(code);
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = code;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        ta.remove();
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      if (videoId && productId) {
        enqueueEvent({
          type: "coupon_copy",
          targetId: videoId,
          meta: { productId },
          at: Date.now(),
        });
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } else {
      toast("Copy this code manually: " + code);
    }
  };

  const iconSize = size === "sm" ? 11 : 13;
  return (
    <button
      type="button"
      onClick={copy}
      aria-live="polite"
      aria-label={copied ? `Coupon code ${code} copied` : `Copy coupon code ${code}`}
      className={["ui-coupon", size === "sm" ? "ui-coupon--sm" : "ui-coupon--md", className].filter(Boolean).join(" ")}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size === "sm" ? 3 : 5,
        fontSize: size === "sm" ? 10 : 12,
        fontWeight: 700,
        letterSpacing: "0.04em",
        color: copied
          ? "var(--ui-coupon-ok, var(--color-success))"
          : "var(--ui-coupon-ink, var(--fn-ink-2, var(--color-ink2)))",
        padding: size === "sm" ? "2px 6px" : "4px 9px",
        border: `1px dashed ${
          copied
            ? "color-mix(in srgb, var(--ui-coupon-ok, var(--color-success)) 55%, transparent)"
            : "var(--ui-coupon-rule, var(--color-line-strong))"
        }`,
        borderRadius: "var(--radius-full)",
        background: "transparent",
        cursor: "pointer",
        whiteSpace: "nowrap",
        transition: "color 150ms ease, border-color 150ms ease",
      }}
    >
      {copied ? (
        <Check size={iconSize} strokeWidth={2.5} aria-hidden />
      ) : (
        <Copy size={iconSize} strokeWidth={2} aria-hidden />
      )}
      {copied ? "Copied" : code}
    </button>
  );
}
