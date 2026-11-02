"use client";

import React, { useState } from "react";
import { ArrowRight, Play, Sparkles, ShieldCheck, Video, CheckCircle2 } from "lucide-react";
import type { CreatorHighlight } from "../../types";

const DEFAULT_CREATORS: CreatorHighlight[] = [
  {
    handle: "ananya_style",
    name: "Ananya Sharma",
    avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80",
    specialty: "Minimalist Streetwear & Fits",
    videoTitle: "Oversized Linen Shirt Review",
    videoThumbnail: "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=600&auto=format&fit=crop&q=80",
  },
  {
    handle: "kabir_tech",
    name: "Kabir Sengupta",
    avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80",
    specialty: "Desk Setups & Audio",
    videoTitle: "Best ANC Wireless Headphones 2026",
    videoThumbnail: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&auto=format&fit=crop&q=80",
  },
  {
    handle: "priya_glow",
    name: "Priya Mukherjee",
    avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop&q=80",
    specialty: "Clean Skincare Finds",
    videoTitle: "Glass Skin Serum 30-Day Results",
    videoThumbnail: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600&auto=format&fit=crop&q=80",
  },
];

export default function WelcomeHeroStep({
  creators = DEFAULT_CREATORS,
  onStart,
}: {
  creators?: CreatorHighlight[];
  onStart: () => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const activeCreator = creators[activeIdx] || creators[0] || DEFAULT_CREATORS[0];

  return (
    <section className="tob-screen" aria-labelledby="tob-welcome-heading">
      <div className="tob-welcome-hero">
        <div className="tob-badge-brand">
          <Sparkles size={13} style={{ color: "#ff7e54" }} />
          <span style={{ fontSize: 12, fontWeight: 700, color: "#ffffff" }}>
            Getnayi Discovery Platform
          </span>
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            margin: "4px auto 16px",
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              background: "linear-gradient(135deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.04) 100%)",
              border: "1px solid rgba(255, 255, 255, 0.16)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.2)",
            }}
          >
            <img src="/brand/getnayi-mark.svg" alt="" width={24} height={24} />
          </div>
          <img
            src="/brand/getnayi-wordmark-tight.svg"
            alt="Getnayi"
            height={26}
            style={{ height: 26, width: "auto" }}
          />
        </div>

        <h1 id="tob-welcome-heading" className="tob-title" style={{ maxWidth: 540, margin: "0 auto" }}>
          Watch real creator reviews.<br />
          <span style={{ background: "linear-gradient(135deg, #ff5722, #ff9800)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Discover trending drops.
          </span>
        </h1>

        <p className="tob-subtitle" style={{ maxWidth: 480, margin: "12px auto 20px" }}>
          Authentic video reviews featuring direct affiliate links to 3rd-party stores. Zero ads, pure curated discovery.
        </p>

        {/* Dual Stage: True 9:16 Video Reel + Handcrafted Pillars */}
        <div className="tob-hero-split-stage">
          {/* True 9:16 Reel Showcase (Zero text labels, pure vertical video card) */}
          <div className="tob-hero-reel-col">
            <div
              className="tob-reel-card"
              style={{
                backgroundImage: `url(${
                  activeCreator.videoThumbnail ||
                  "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600&auto=format&fit=crop&q=80"
                })`,
              }}
            >
              <div className="tob-reel-scrim" />

              <div className="tob-reel-play-btn">
                <Play size={22} fill="#ffffff" style={{ marginLeft: 2 }} />
              </div>

              <div className="tob-reel-footer">
                <div className="tob-reel-title">{activeCreator.videoTitle || "Daily Streetwear & EDC"}</div>
                <div className="tob-reel-author">
                  <div className="tob-reel-author-avatar">
                    {activeCreator.avatarUrl ? (
                      <img
                        src={activeCreator.avatarUrl}
                        alt={activeCreator.name}
                        style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
                      />
                    ) : (
                      <span>{activeCreator.name.charAt(0)}</span>
                    )}
                  </div>
                  <div className="tob-reel-author-meta">
                    <div style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 700, fontSize: 13 }}>
                      <span>{activeCreator.name}</span>
                      <CheckCircle2 size={13} style={{ color: "#ff7e54" }} />
                    </div>
                    <span style={{ fontSize: 11, color: "rgba(255,255,255,0.6)" }}>
                      @{activeCreator.handle}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Creator Switcher Buttons */}
            {creators.length > 1 && (
              <div className="tob-reel-switchers">
                {creators.slice(0, 3).map((c, i) => (
                  <button
                    key={c.handle}
                    type="button"
                    className={`tob-reel-switch-btn ${i === activeIdx ? "tob-reel-switch-btn--active" : ""}`}
                    onClick={() => setActiveIdx(i)}
                  >
                    <span>{c.name.split(" ")[0]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3 Pillars with Custom Handcrafted Icon Badges */}
          <div className="tob-feature-stack">
            <div className="tob-feature-card">
              <div className="tob-feature-custom-icon tob-feature-custom-icon--video">
                <Video size={20} strokeWidth={2.4} />
              </div>
              <div>
                <div className="tob-feature-title">Authentic Reviews</div>
                <div className="tob-feature-desc">Wear tests, audio demos, and unboxings by trusted creators.</div>
              </div>
            </div>

            <div className="tob-feature-card">
              <div className="tob-feature-custom-icon tob-feature-custom-icon--deals">
                <Sparkles size={20} strokeWidth={2.4} />
              </div>
              <div>
                <div className="tob-feature-title">Direct Affiliate Store Links</div>
                <div className="tob-feature-desc">Tap products straight from videos to explore on 3rd-party stores.</div>
              </div>
            </div>

            <div className="tob-feature-card">
              <div className="tob-feature-custom-icon tob-feature-custom-icon--shield">
                <ShieldCheck size={20} strokeWidth={2.4} />
              </div>
              <div>
                <div className="tob-feature-title">Verified Brand Deals</div>
                <div className="tob-feature-desc">Brands apply for sponsored slots on the Deals showcase page.</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <button type="button" className="tob-cta" onClick={onStart}>
        <span>Start Curating Your Feed</span>
        <ArrowRight size={16} strokeWidth={2.5} />
      </button>

      <div className="tob-micro">Takes 30 seconds · No credit card required</div>
    </section>
  );
}
