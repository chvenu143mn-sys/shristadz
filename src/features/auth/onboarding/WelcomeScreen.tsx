"use client";

import { useState } from "react";
import { Play } from "lucide-react";

export type CreatorTile = { handle: string; imageUrl: string | null };

export default function WelcomeScreen({
  onStart,
  creators = [],
}: {
  onStart: () => void;
  creators?: CreatorTile[];
}) {
  const [markState, setMarkState] = useState<0 | 1 | 2>(0);

  return (
    <section className="au-onbScreen" data-testid="ob-welcome">
      <div className="au-onbBrandRow">
        {markState === 2 ? (
          <span className="au-onbBrandText">Getnayi</span>
        ) : markState === 1 ? (
          <img
            className="au-onbBrandMark au-onbBrandMark--glyph"
            src="/brand/getnayi-mark-v2.svg"
            alt="Getnayi"
            width={36}
            height={36}
            decoding="async"
            onError={() => setMarkState(2)}
          />
        ) : (
          <img
            className="au-onbBrandMark"
            src="/brand/getnayi-wordmark-tight.svg"
            alt="Getnayi"
            width={84}
            height={22}
            decoding="async"
            onError={() => setMarkState(1)}
          />
        )}
      </div>
      <div className="au-onbStage">
        <h1 className="au-onbTitle">From video to product, one tap away</h1>
        <p className="au-onbSub">
          Watch creators you trust and discover the products &amp; deals they love. No carts, no pressure.
        </p>
        <div className="au-onbLanes" aria-hidden={creators.length < 1 ? true : undefined}>
          {creators.slice(0, 3).map((c) => (
            <span key={c.handle} className="au-onbLane au-onbLane--cre">
              <span className="au-onbLanePlay">
                <Play size={9} strokeWidth={2.5} />
              </span>
              {c.imageUrl ? (
                <img
                  className="au-onbLaneAva"
                  src={c.imageUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : null}
              <span className="au-onbLaneHandle">@{c.handle}</span>
            </span>
          ))}
          {creators.length < 1 ? (
            <>
              <span className="au-onbLane">
                <span className="au-onbLanePlay">
                  <Play size={9} strokeWidth={2.5} />
                </span>
                <span className="au-onbLaneTag" style={{ width: 26 }} />
              </span>
              <span className="au-onbLane au-onbLane--accent">
                <span className="au-onbLanePlay">
                  <Play size={9} strokeWidth={2.5} />
                </span>
                <span className="au-onbLaneTag" style={{ width: 18 }} />
              </span>
              <span className="au-onbLane">
                <span className="au-onbLanePlay">
                  <Play size={9} strokeWidth={2.5} />
                </span>
                <span className="au-onbLaneTag" style={{ width: 34 }} />
              </span>
            </>
          ) : null}
        </div>
      </div>
      <button type="button" className="au-onbCta" onClick={onStart}>
        Get started
      </button>
      <p className="au-onbMicro">Takes under a minute · You can skip the extras</p>
    </section>
  );
}
