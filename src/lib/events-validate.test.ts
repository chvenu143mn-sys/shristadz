import { describe, it, expect, vi } from "vitest";
import {
  capViewProgress,
  extractViewIds,
  filterThrottledCouponCopies,
  filterThrottledImpressions,
  filterThrottledProductEvents,
  filterThrottledProfileVisits,
  filterThrottledViews,
  sanitizeEvents,
  toRpcEvents,
} from "./events-validate";

const guid = (n: number) => `abcdef${String(n).padStart(2, "0")}-1234-5678-9abc-def012345678`;

describe("sanitizeEvents", () => {
  it("keeps events with valid type and guid targetId", () => {
    const { valid, droppedInvalid } = sanitizeEvents([
      { type: "view", targetId: guid(1), at: 1 },
      { type: "like", targetId: guid(2), at: 2 },
    ]);
    expect(valid).toHaveLength(2);
    expect(droppedInvalid).toBe(0);
  });

  it("drops every event whose targetId fails isValidGuid", () => {
    const { valid, droppedInvalid } = sanitizeEvents([
      { type: "view", targetId: "x", at: 1 },
      { type: "like", targetId: "", at: 2 },
      { type: "view", targetId: 42, at: 3 },
      { type: "view", at: 4 },
      { type: "view", targetId: guid(5), at: 5 },
    ]);
    expect(valid).toHaveLength(1);
    expect(droppedInvalid).toBe(4);
  });

  it("drops unknown event types", () => {
    const { valid, droppedInvalid } = sanitizeEvents([
      { type: "nope", targetId: guid(1), at: 1 },
      { type: "view", targetId: guid(2), at: 2 },
    ]);
    expect(valid).toHaveLength(1);
    expect(droppedInvalid).toBe(1);
  });

  it("keeps profile_visit and product_impression", () => {
    const { valid, droppedInvalid } = sanitizeEvents([
      { type: "profile_visit", targetId: guid(1), at: 1 },
      { type: "product_impression", targetId: guid(2), at: 2, meta: { productId: guid(3) } },
    ]);
    expect(valid).toHaveLength(2);
    expect(droppedInvalid).toBe(0);
  });

  it("keeps coupon_copy", () => {
    const { valid, droppedInvalid } = sanitizeEvents([
      { type: "coupon_copy", targetId: guid(1), at: 1, meta: { productId: guid(2) } },
    ]);
    expect(valid).toHaveLength(1);
    expect(droppedInvalid).toBe(0);
  });

  it("drops non-object entries", () => {
    const { valid, droppedInvalid } = sanitizeEvents([null, "x", 7, { type: "view", targetId: guid(3), at: 1 }]);
    expect(valid).toHaveLength(1);
    expect(droppedInvalid).toBe(3);
  });
});

describe("capViewProgress", () => {
  it("caps combined view and progress events at ten", () => {
    const events = Array.from({ length: 14 }, (_, i) => ({
      type: (i % 2 === 0 ? "view" : "progress") as "view" | "progress",
      targetId: guid(i + 1),
      at: i,
    }));
    const { kept, droppedCapped } = capViewProgress(events, 10);
    expect(kept).toHaveLength(10);
    expect(droppedCapped).toBe(4);
  });

  it("leaves non-view events untouched", () => {
    const events = [
      { type: "like" as const, targetId: guid(1), at: 1 },
      { type: "view" as const, targetId: guid(2), at: 2 },
    ];
    const { kept, droppedCapped } = capViewProgress(events, 10);
    expect(kept).toHaveLength(2);
    expect(droppedCapped).toBe(0);
  });
});

describe("extractViewIds", () => {
  it("returns deduped view ids capped at ten", () => {
    const events = Array.from({ length: 12 }, (_, i) => ({
      type: "view" as const,
      targetId: guid((i % 11) + 1),
      at: i,
    }));
    expect(extractViewIds(events)).toHaveLength(10);
  });

  it("ignores non-view events", () => {
    const events = [
      { type: "like" as const, targetId: guid(1), at: 1 },
      { type: "view" as const, targetId: guid(2), at: 2 },
    ];
    expect(extractViewIds(events)).toEqual([guid(2)]);
  });
});

describe("filterThrottledViews", () => {
  it("drops view ids rejected by the limiter", async () => {
    const consume = vi.fn(async (key: string) =>
      key.endsWith(guid(1)) ? { ok: false as const } : { ok: true as const }
    );
    const { allowed, droppedThrottled } = await filterThrottledViews([guid(1), guid(2)], "1.2.3.4", consume);
    expect(allowed).toEqual([guid(2)]);
    expect(droppedThrottled).toBe(1);
    expect(consume).toHaveBeenCalledWith(`events:view:1.2.3.4:${guid(1)}`);
  });

  it("allows everything when the limiter passes", async () => {
    const { allowed, droppedThrottled } = await filterThrottledViews([guid(1)], "9.9.9.9", async () => ({ ok: true as const }));
    expect(allowed).toEqual([guid(1)]);
    expect(droppedThrottled).toBe(0);
  });
});

describe("filterThrottledProductEvents", () => {
  const productEvent = (type: "product_open" | "store_click", productId: string, at = 1) => ({
    type,
    targetId: guid(1),
    at,
    meta: { productId },
  });

  it("drops product events rejected by the limiter", async () => {
    const consume = vi.fn(async (key: string) => ({ ok: !key.endsWith(guid(9)) }));
    const { kept, droppedThrottled } = await filterThrottledProductEvents(
      [productEvent("store_click", guid(9)), productEvent("store_click", guid(8))],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(1);
    expect(droppedThrottled).toBe(1);
    expect(consume).toHaveBeenCalledWith(`events:product:1.2.3.4:${guid(9)}`);
  });

  it("passes non-commerce events through untouched", async () => {
    const consume = vi.fn(async () => ({ ok: false }));
    const { kept, droppedThrottled } = await filterThrottledProductEvents(
      [
        { type: "view", targetId: guid(1), at: 1 },
        { type: "like", targetId: guid(2), at: 2 },
      ],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(2);
    expect(droppedThrottled).toBe(0);
    expect(consume).not.toHaveBeenCalled();
  });

  it("drops commerce events that carry no productId", async () => {
    const consume = vi.fn(async () => ({ ok: true }));
    const { kept, droppedThrottled } = await filterThrottledProductEvents(
      [{ type: "store_click", targetId: guid(1), at: 1 }],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(0);
    expect(droppedThrottled).toBe(1);
    expect(consume).not.toHaveBeenCalled();
  });

  it("consumes one budget per product so alternating types cannot double it", async () => {
    const consume = vi.fn(async () => ({ ok: true }));
    const { kept } = await filterThrottledProductEvents(
      [
        productEvent("product_open", guid(4), 1),
        productEvent("store_click", guid(4), 2),
        productEvent("product_open", guid(4), 3),
      ],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(3);
    expect(consume).toHaveBeenCalledTimes(1);
  });

  it("throttles each product independently", async () => {
    const consume = vi.fn(async () => ({ ok: true }));
    await filterThrottledProductEvents(
      [productEvent("store_click", guid(1), 1), productEvent("store_click", guid(2), 2)],
      "1.2.3.4",
      consume
    );
    expect(consume).toHaveBeenCalledTimes(2);
  });
});

describe("toRpcEvents", () => {
  it("maps video events to videoId and commerce events to videoId + meta productId", () => {
    const rpc = toRpcEvents([
      { type: "view", targetId: guid(1), at: 1 },
      { type: "product_open", targetId: guid(2), at: 2, meta: { productId: guid(4) } },
      { type: "store_click", targetId: guid(2), at: 3, meta: { productId: guid(4) } },
      { type: "follow", targetId: guid(3), at: 4 },
    ]);
    expect(rpc[0]).toMatchObject({ type: "view", videoId: guid(1) });
    // targetId is the VIDEO; the product link id rides in meta.productId.
    // Storing targetId as productLinkId left video_id null and broke
    // per-video analytics (store clicks always zero).
    expect(rpc[1]).toMatchObject({ type: "product_open", videoId: guid(2), productLinkId: guid(4) });
    expect(rpc[2]).toMatchObject({ type: "store_click", videoId: guid(2), productLinkId: guid(4) });
    expect(rpc[3]).toMatchObject({ type: "follow", targetId: guid(3) });
  });

  it("omits productLinkId when commerce meta lacks productId", () => {
    const rpc = toRpcEvents([{ type: "store_click", targetId: guid(2), at: 1 }]);
    expect(rpc[0]).toMatchObject({ type: "store_click", videoId: guid(2) });
    expect(rpc[0]).not.toHaveProperty("productLinkId");
  });

  it("carries meta through", () => {
    const rpc = toRpcEvents([{ type: "view", targetId: guid(1), at: 1, meta: { p: 1 } }]);
    expect(rpc[0]).toMatchObject({ meta: { p: 1 } });
  });

  it("maps product_impression like product_open (video + productLinkId)", () => {
    const rpc = toRpcEvents([
      { type: "product_impression", targetId: guid(2), at: 1, meta: { productId: guid(4) } },
    ]);
    expect(rpc[0]).toMatchObject({
      type: "product_impression",
      videoId: guid(2),
      productLinkId: guid(4),
    });
  });

  it("maps profile_visit to targetId (the profile owner's user id)", () => {
    const rpc = toRpcEvents([{ type: "profile_visit", targetId: guid(3), at: 1 }]);
    expect(rpc[0]).toMatchObject({ type: "profile_visit", targetId: guid(3) });
    expect(rpc[0]).not.toHaveProperty("videoId");
  });

  it("maps coupon_copy like product_open (video + productLinkId)", () => {
    const rpc = toRpcEvents([
      { type: "coupon_copy", targetId: guid(2), at: 1, meta: { productId: guid(4) } },
    ]);
    expect(rpc[0]).toMatchObject({ type: "coupon_copy", videoId: guid(2), productLinkId: guid(4) });
  });
});

describe("filterThrottledProfileVisits", () => {
  const visit = (targetId: string) => ({ type: "profile_visit" as const, targetId, at: 1 });

  it("uses its own events:profile budget key per target", async () => {
    const consume = vi.fn(async () => ({ ok: true as const }));
    const { kept } = await filterThrottledProfileVisits([visit(guid(1))], "1.2.3.4", consume);
    expect(kept).toHaveLength(1);
    expect(consume).toHaveBeenCalledWith(`events:profile:1.2.3.4:${guid(1)}`);
  });

  it("drops profile_visit without a guid targetId and never consumes budget", async () => {
    const consume = vi.fn(async () => ({ ok: true as const }));
    const { kept, droppedThrottled } = await filterThrottledProfileVisits(
      [{ type: "profile_visit", targetId: "not a user id!", at: 1 }],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(0);
    expect(droppedThrottled).toBe(1);
    expect(consume).not.toHaveBeenCalled();
  });

  it("passes non-profile events through without consuming", async () => {
    const consume = vi.fn(async () => ({ ok: false as const }));
    const { kept, droppedThrottled } = await filterThrottledProfileVisits(
      [
        { type: "view", targetId: guid(1), at: 1 },
        { type: "save", targetId: guid(2), at: 2 },
      ],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(2);
    expect(droppedThrottled).toBe(0);
    expect(consume).not.toHaveBeenCalled();
  });

  it("dedupes repeated visits to the same profile in one batch", async () => {
    const consume = vi.fn(async () => ({ ok: true as const }));
    await filterThrottledProfileVisits([visit(guid(1)), visit(guid(1))], "1.2.3.4", consume);
    expect(consume).toHaveBeenCalledTimes(1);
  });
});

describe("filterThrottledImpressions", () => {
  const impression = (productId: string) => ({
    type: "product_impression" as const,
    targetId: guid(1),
    at: 1,
    meta: { productId },
  });

  it("uses a separate events:impression budget so it can never starve commerce", async () => {
    const consume = vi.fn(async () => ({ ok: true as const }));
    const { kept } = await filterThrottledImpressions([impression(guid(4))], "1.2.3.4", consume);
    expect(kept).toHaveLength(1);
    expect(consume).toHaveBeenCalledWith(`events:impression:1.2.3.4:${guid(4)}`);
  });

  it("drops impressions without meta.productId", async () => {
    const consume = vi.fn(async () => ({ ok: true as const }));
    const { kept, droppedThrottled } = await filterThrottledImpressions(
      [{ type: "product_impression", targetId: guid(1), at: 1 }],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(0);
    expect(droppedThrottled).toBe(1);
    expect(consume).not.toHaveBeenCalled();
  });

  it("leaves every other event type untouched", async () => {
    const consume = vi.fn(async () => ({ ok: false as const }));
    const { kept, droppedThrottled } = await filterThrottledImpressions(
      [
        { type: "product_open", targetId: guid(1), at: 1, meta: { productId: guid(2) } },
        { type: "view", targetId: guid(3), at: 2 },
      ],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(2);
    expect(droppedThrottled).toBe(0);
    expect(consume).not.toHaveBeenCalled();
  });
});

describe("filterThrottledCouponCopies", () => {
  const copy = (productId: string) => ({
    type: "coupon_copy" as const,
    targetId: guid(1),
    at: 1,
    meta: { productId },
  });

  it("uses its own events:coupon budget per product", async () => {
    const consume = vi.fn(async () => ({ ok: true as const }));
    const { kept } = await filterThrottledCouponCopies([copy(guid(4))], "1.2.3.4", consume);
    expect(kept).toHaveLength(1);
    expect(consume).toHaveBeenCalledWith(`events:coupon:1.2.3.4:${guid(4)}`);
  });

  it("drops coupon_copy without meta.productId and never consumes budget", async () => {
    const consume = vi.fn(async () => ({ ok: true as const }));
    const { kept, droppedThrottled } = await filterThrottledCouponCopies(
      [{ type: "coupon_copy", targetId: guid(1), at: 1 }],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(0);
    expect(droppedThrottled).toBe(1);
    expect(consume).not.toHaveBeenCalled();
  });

  it("leaves every other event type untouched", async () => {
    const consume = vi.fn(async () => ({ ok: false as const }));
    const { kept, droppedThrottled } = await filterThrottledCouponCopies(
      [
        { type: "store_click", targetId: guid(1), at: 1, meta: { productId: guid(2) } },
        { type: "view", targetId: guid(3), at: 2 },
      ],
      "1.2.3.4",
      consume
    );
    expect(kept).toHaveLength(2);
    expect(droppedThrottled).toBe(0);
    expect(consume).not.toHaveBeenCalled();
  });
});
