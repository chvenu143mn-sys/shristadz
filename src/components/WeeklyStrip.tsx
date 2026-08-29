"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { enqueueEvent } from "@/lib/batch-events";
import "@/features/ui/ui.css";

type WV = { id: string; title: string; thumbnailUrl: string | null; viewCount: number };

export function WeeklyStrip() {
  const [videos, setVideos] = useState<WV[] | null>(null);
  const [theme, setTheme] = useState<string>("Before you buy this week");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/weekly", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((j) => {
        if (!cancelled) {
          setVideos(Array.isArray(j.videos) ? j.videos.slice(0, 8) : []);
          if (j.theme) setTheme(j.theme);
        }
      })
      .catch(() => { if (!cancelled) setVideos([]); });
    return () => { cancelled = true; };
  }, []);

  if (!videos || videos.length === 0) return null;

  return (
    <section style={{ marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "0 16px" }}>
        <Flame size={14} style={{ color: "#FF6A00" }} />
        <h2 style={{ fontSize: 13, fontWeight: 600, color: "#FFFFFF" }}>{theme} · Is hafte ka before-you-buy</h2>
      </div>
      <p style={{ padding: "0 16px", fontSize: 11, color: "rgba(255,255,255,.48)" }}>Naya drop har week — dekho phir kharido</p>
      <div className="no-scrollbar" style={{ marginTop: 8, display: "flex", gap: 8, overflowX: "auto", padding: "0 16px 8px" }}>
        {videos.map((v) => (
          <Link
            key={v.id}
            href={`/video/${v.id}`}
            onClick={() => enqueueEvent({ type: "weekly_click", targetId: v.id, meta: { source: "weekly_strip" }, at: Date.now() })}
            style={{ width: 128, flexShrink: 0, overflow: "hidden", borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", background: "#111318" }}
          >
            <div style={{ aspectRatio: "3 / 4", width: "100%", background: "#18191F" }}>
              {v.thumbnailUrl ? <OptimizedImage src={v.thumbnailUrl} alt="" /> : <div style={{ height: "100%", width: "100%", background: "#18191F" }} />}
            </div>
            <div style={{ padding: 6 }}>
              <p style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 11, fontWeight: 500, lineHeight: 1.4, color: "#FFFFFF" }}>{v.title}</p>
              <p style={{ marginTop: 2, fontSize: 11, color: "rgba(255,255,255,.48)" }}>{v.viewCount} views</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
