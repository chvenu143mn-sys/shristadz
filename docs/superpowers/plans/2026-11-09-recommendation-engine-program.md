# Recommendation Engine — Program Charter

> **Status: OPEN.** Web feed ranking currently comes from the `get_feed_videos` Postgres RPC (recency-oriented). A weighted, diversified ranking requires (a) a pure scoring library — being built in this session — and (b) a hand-applied SQL migration to consume it inside the RPC. (b) touches production query behavior and is chartered separately.

## Scoring model (agreed baseline)

- Signals & starting weights: watch time 25%, completion 20%, saves 15%, shares/likes/product clicks/category ~10% each, repeat watches 5%.
- Two interest axes: **content** (watched/liked/repeated) vs **commercial** (product clicks, brand visits, saves).
- 3-stage pipeline: candidate generation → ranking → re-ranking (category/creator diversity, freshness, hide-viewed; small exploration allocation).
- Recency decay + negative-feedback penalty (skipped early, Not Interested).

## Deliverables

1. `src/features/recommendations/` — pure modules: signal normalization, candidate scoring, diversity re-ranking, exploration selection. Unit-tested.
2. SQL migration: wrap/parameterize `get_feed_videos` ranking (or a new RPC) to accept score inputs; keep RLS untouched; hand-applied via SQL editor per repo rules.
3. Telemetry hooks: feed_loaded/video_start/feed_scroll events feed the signal store.

## Guardrails

- Only addresses the web feed; mobile consumes the same API.
- No schema drops; no RLS weakening; indexes only with EXPLAIN ANALYZE.
- Land behind the existing cursor contract so pagination stays stable.
