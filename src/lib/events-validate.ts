import { isValidGuid } from "./validate";
import { rateLimit } from "./rate-limit";

export type BatchEventType =
  | "view"
  | "like"
  | "save"
  | "share"
  | "comment"
  | "follow"
  | "progress"
  | "product_open"
  | "store_click"
  | "weekly_click"
  | "landing_view"
  | "profile_visit"
  | "product_impression"
  | "coupon_copy";

const KNOWN_TYPES: ReadonlySet<string> = new Set([
  "view",
  "like",
  "save",
  "share",
  "comment",
  "follow",
  "progress",
  "product_open",
  "store_click",
  "weekly_click",
  "landing_view",
  "profile_visit",
  "product_impression",
  "coupon_copy",
]);

export type BatchEvent = {
  type: BatchEventType;
  targetId: string;
  meta?: Record<string, unknown>;
  at: number;
};

export type ThrottleConsume = (key: string) => Promise<{ ok: boolean }>;

async function defaultConsume(key: string): Promise<{ ok: boolean }> {
  return rateLimit({ key, limit: 5, windowMs: 60_000 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeEvents(inputs: unknown): { valid: BatchEvent[]; droppedInvalid: number } {
  if (!Array.isArray(inputs)) return { valid: [], droppedInvalid: 0 };
  const valid: BatchEvent[] = [];
  let droppedInvalid = 0;
  for (const item of inputs) {
    if (!isRecord(item)) {
      droppedInvalid += 1;
      continue;
    }
    const type = item["type"];
    const targetId = item["targetId"];
    if (typeof type !== "string" || !KNOWN_TYPES.has(type)) {
      droppedInvalid += 1;
      continue;
    }
    if (typeof targetId !== "string" || !isValidGuid(targetId)) {
      droppedInvalid += 1;
      continue;
    }
    const event: BatchEvent = {
      type: type as BatchEventType,
      targetId,
      at: typeof item["at"] === "number" ? item["at"] : 0,
    };
    if (isRecord(item["meta"])) event.meta = item["meta"];
    valid.push(event);
  }
  return { valid, droppedInvalid };
}

export function capViewProgress(events: BatchEvent[], limit = 10): { kept: BatchEvent[]; droppedCapped: number } {
  const kept: BatchEvent[] = [];
  let seen = 0;
  let droppedCapped = 0;
  for (const event of events) {
    if (event.type === "view" || event.type === "progress") {
      if (seen >= limit) {
        droppedCapped += 1;
        continue;
      }
      seen += 1;
    }
    kept.push(event);
  }
  return { kept, droppedCapped };
}

export function extractViewIds(events: BatchEvent[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const event of events) {
    if (event.type !== "view") continue;
    if (seen.has(event.targetId)) continue;
    seen.add(event.targetId);
    ids.push(event.targetId);
    if (ids.length >= 10) break;
  }
  return ids;
}

export async function filterThrottledViews(
  viewIds: string[],
  ip: string,
  consume: ThrottleConsume = defaultConsume
): Promise<{ allowed: string[]; droppedThrottled: number }> {
  const allowed: string[] = [];
  let droppedThrottled = 0;
  for (const videoId of viewIds) {
    const result = await consume(`events:view:${ip}:${videoId}`);
    if (result.ok) allowed.push(videoId);
    else droppedThrottled += 1;
  }
  return { allowed, droppedThrottled };
}

async function defaultProductConsume(key: string): Promise<{ ok: boolean }> {
  return rateLimit({ key, limit: 10, windowMs: 60_000 });
}

/**
 * `product_open` and `store_click` are money-relevant: they feed creator CTR
 * and per-product click counts. Unlike `view`
 * they were previously unthrottled, so a caller could inflate another
 * creator's numbers at will.
 *
 * Throttle per IP + product, counting both event types together so an
 * attacker cannot alternate types to double the budget. 10/min is generous
 * for real shopping behaviour and caps automated inflation.
 */
export async function filterThrottledProductEvents(
  events: BatchEvent[],
  ip: string,
  consume: ThrottleConsume = defaultProductConsume
): Promise<{ kept: BatchEvent[]; droppedThrottled: number }> {
  const kept: BatchEvent[] = [];
  const decided = new Map<string, boolean>();
  let droppedThrottled = 0;

  for (const event of events) {
    if (event.type !== "product_open" && event.type !== "store_click") {
      kept.push(event);
      continue;
    }
    const productId = typeof event.meta?.productId === "string" ? event.meta.productId : "";
    if (!productId) {
      droppedThrottled += 1;
      continue;
    }
    let allowed = decided.get(productId);
    if (allowed === undefined) {
      const result = await consume(`events:product:${ip}:${productId}`);
      allowed = result.ok;
      decided.set(productId, allowed);
    }
    if (allowed) kept.push(event);
    else droppedThrottled += 1;
  }

  return { kept, droppedThrottled };
}

export function toRpcEvents(events: BatchEvent[]): Record<string, unknown>[] {
  return events.map((event) => {
    const base: Record<string, unknown> = { type: event.type };
    if (event.meta) base["meta"] = event.meta;
    switch (event.type) {
      case "view":
      case "progress":
      case "like":
      case "save":
      case "share":
      case "comment":
        base["videoId"] = event.targetId;
        break;
      case "product_open":
      case "store_click":
      case "product_impression":
      case "coupon_copy":
        // Client contract: targetId is the VIDEO id; the product link id
        // rides in meta.productId. Writing targetId into productLinkId
        // stored the video id as the product and left video_id null —
        // creator analytics showed zero store clicks for every video.
        base["videoId"] = event.targetId;
        if (typeof event.meta?.productId === "string" && event.meta.productId) {
          base["productLinkId"] = event.meta.productId;
        }
        break;
      default:
        base["targetId"] = event.targetId;
    }
    return base;
  });
}

async function defaultProfileConsume(key: string): Promise<{ ok: boolean }> {
  return rateLimit({ key, limit: 4, windowMs: 60_000 });
}

/**
 * `profile_visit` targets a profile id (default RPC mapping keeps it in
 * target_id). GUID is mandatory or the visit would land on garbage rows;
 * 4/min/IP/profile absorbs reload loops but still counts real revisits.
 */
export async function filterThrottledProfileVisits(
  events: BatchEvent[],
  ip: string,
  consume: ThrottleConsume = defaultProfileConsume
): Promise<{ kept: BatchEvent[]; droppedThrottled: number }> {
  const kept: BatchEvent[] = [];
  const decided = new Map<string, boolean>();
  let droppedThrottled = 0;

  for (const event of events) {
    if (event.type !== "profile_visit") {
      kept.push(event);
      continue;
    }
    if (!isValidGuid(event.targetId)) {
      droppedThrottled += 1;
      continue;
    }
    let allowed = decided.get(event.targetId);
    if (allowed === undefined) {
      const result = await consume(`events:profile:${ip}:${event.targetId}`);
      allowed = result.ok;
      decided.set(event.targetId, allowed);
    }
    if (allowed) kept.push(event);
    else droppedThrottled += 1;
  }

  return { kept, droppedThrottled };
}

async function defaultImpressionConsume(key: string): Promise<{ ok: boolean }> {
  return rateLimit({ key, limit: 30, windowMs: 60_000 });
}

async function defaultCouponConsume(key: string): Promise<{ ok: boolean }> {
  return rateLimit({ key, limit: 10, windowMs: 60_000 });
}

/**
 * `coupon_copy` feeds the Coupon copies metric (creator + video analytics).
 * Own 10/min/IP/product budget so it can never starve the store_click budget.
 */
export async function filterThrottledCouponCopies(
  events: BatchEvent[],
  ip: string,
  consume: ThrottleConsume = defaultCouponConsume
): Promise<{ kept: BatchEvent[]; droppedThrottled: number }> {
  const kept: BatchEvent[] = [];
  const decided = new Map<string, boolean>();
  let droppedThrottled = 0;

  for (const event of events) {
    if (event.type !== "coupon_copy") {
      kept.push(event);
      continue;
    }
    const productId = typeof event.meta?.productId === "string" ? event.meta.productId : "";
    if (!productId) {
      droppedThrottled += 1;
      continue;
    }
    let allowed = decided.get(productId);
    if (allowed === undefined) {
      const result = await consume(`events:coupon:${ip}:${productId}`);
      allowed = result.ok;
      decided.set(productId, allowed);
    }
    if (allowed) kept.push(event);
    else droppedThrottled += 1;
  }

  return { kept, droppedThrottled };
}

/**
 * `product_impression` is a visibility signal, not money-relevant: it gets
 * its own generous 30/min/IP/product budget so impressions can never consume
 * the shared product_open/store_click budget, while still capping scripted
 * inflation (a real viewer sees a handful of cards per minute).
 */
export async function filterThrottledImpressions(
  events: BatchEvent[],
  ip: string,
  consume: ThrottleConsume = defaultImpressionConsume
): Promise<{ kept: BatchEvent[]; droppedThrottled: number }> {
  const kept: BatchEvent[] = [];
  const decided = new Map<string, boolean>();
  let droppedThrottled = 0;

  for (const event of events) {
    if (event.type !== "product_impression") {
      kept.push(event);
      continue;
    }
    const productId = typeof event.meta?.productId === "string" ? event.meta.productId : "";
    if (!productId) {
      droppedThrottled += 1;
      continue;
    }
    let allowed = decided.get(productId);
    if (allowed === undefined) {
      const result = await consume(`events:impression:${ip}:${productId}`);
      allowed = result.ok;
      decided.set(productId, allowed);
    }
    if (allowed) kept.push(event);
    else droppedThrottled += 1;
  }

  return { kept, droppedThrottled };
}
