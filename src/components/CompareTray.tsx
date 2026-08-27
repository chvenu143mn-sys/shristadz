"use client";

import Link from "next/link";
import { Scale, X } from "lucide-react";
import { useCompare } from "@/features/products/compareStore";
import "@/features/ui/ui.css";

export function CompareTray() {
  const { ids, count, clear } = useCompare();
  if (count === 0) return null;
  const href = `/compare?ids=${ids.map(encodeURIComponent).join(",")}`;
  return (
    <div style={{ position: "fixed", left: 0, right: 0, bottom: 76, zIndex: 30, display: "flex", justifyContent: "center", padding: "0 16px 8px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, borderRadius: 999, border: "1px solid rgba(255,255,255,.08)", background: "#14171C", padding: "8px 12px", boxShadow: "0 12px 24px rgba(0,0,0,.4)" }}>
        <span style={{ display: "flex", width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 999, background: "#F4F5F7", color: "#0B0D10" }}>
          <Scale size={14} />
        </span>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#F4F5F7" }}>Compare ({count}/3)</span>
        <Link href={href} style={{ borderRadius: 999, background: "#E8491D", padding: "6px 12px", fontSize: 11, fontWeight: 600, color: "#fff", textDecoration: "none" }}>
          View
        </Link>
        <button type="button" onClick={clear} aria-label="Clear compare" style={{ width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, border: 0, background: "transparent", color: "rgba(244,245,247,.46)", cursor: "pointer" }}>
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
