import { getTurnstileToken } from "./ui/turnstile-token";

export type InteractionEvent = {
  type: "view" | "like" | "save" | "share" | "comment" | "follow" | "progress" | "product_open" | "store_click" | "profile_visit" | "product_impression" | "coupon_copy";
  targetId: string;
  meta?: Record<string, unknown>;
  at: number;
};

const MAX_QUEUE = 100;
const SIZE_TRIGGER = 20;
const TIME_TRIGGER = 5000;
const ENDPOINT = "/api/events/batch";

// At-least-once with a ceiling. Re-queueing a failed batch is correct (the
// alternative loses every view/like/progress in it), but it must be bounded:
// the flush runs every TIME_TRIGGER, so an undeliverable batch would otherwise
// be re-POSTed forever, burning the viewer's battery and hammering an endpoint
// that is already failing. Two attempts matches the pre-double-send behaviour;
// the backoff spaces the retry out instead of firing it 5s after the failure.
const MAX_ATTEMPTS = 2;
const RETRY_BACKOFF_MS = [15_000, 45_000, 120_000, 300_000];

let queue: InteractionEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
let listenersInstalled = false;

// Per-event, so one poisoned event cannot exhaust the budget of the fresh
// events queued behind it (and a failed batch mixed with new ones does not make
// the new ones inherit the old one's history). Weak: entries die with the
// event, and a delivered batch simply stops being referenced.
const attempts = new WeakMap<InteractionEvent, number>();

function isClient(): boolean {
  return typeof window !== "undefined";
}

function scheduleTimer(delayMs = TIME_TRIGGER, pushOut = false) {
  if (!isClient()) return;
  // pushOut=true replaces a pending timer  -  used by the retry path so the
  // backoff actually delays the next attempt instead of leaving the 5s flush
  // (already armed by the previous enqueue) to fire first.
  if (timer !== null) {
    if (!pushOut) return;
    clearTimeout(timer);
    timer = null;
  }
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, delayMs);
}

function backoffFor(attempt: number): number {
  const idx = Math.min(Math.max(attempt, 1), RETRY_BACKOFF_MS.length) - 1;
  return RETRY_BACKOFF_MS[idx];
}

export function enqueueEvent(ev: InteractionEvent): void {
  if (!isClient()) return;
  ensureListeners();
  if (queue.length >= MAX_QUEUE) queue.shift();
  queue.push(ev);
  if (queue.length >= SIZE_TRIGGER) {
    void flush();
    return;
  }
  scheduleTimer();
}

function buildBody(events: InteractionEvent[]): string {
  const turnstileToken = getTurnstileToken();
  return JSON.stringify(turnstileToken ? { events, turnstileToken } : { events });
}

async function postBatch(events: InteractionEvent[], useBeacon: boolean): Promise<boolean> {
  const body = buildBody(events);
  if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const ok = navigator.sendBeacon(
      ENDPOINT,
      new Blob([body], { type: "application/json" })
    );
    if (ok) return true;
  }
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function flush(useBeacon = false): Promise<void> {
  if (!isClient() || flushing || queue.length === 0) return;
  flushing = true;
  const batch = queue;
  queue = [];
  let backoff = 0;
  try {
    if (await postBatch(batch, useBeacon)) return;
    // At-least-once: re-queue only when BOTH attempts failed. A delivered batch
    // must never be put back  -  the scheduled flush would re-POST it and every
    // view/store_click/progress in it would count twice.
    if (await postBatch(batch, false)) return;
    const pending: InteractionEvent[] = [];
    for (const ev of batch) {
      const attempt = (attempts.get(ev) ?? 0) + 1;
      attempts.set(ev, attempt);
      // Only an exhausted event is dropped; everything else is put back.
      if (attempt < MAX_ATTEMPTS) pending.push(ev);
    }
    if (pending.length === 0) return;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (queue.length >= MAX_QUEUE) queue.shift();
      queue.unshift(pending[i]);
    }
    backoff = backoffFor(attempts.get(pending[0]) ?? 1);
  } finally {
    flushing = false;
    if (queue.length > 0) scheduleTimer(backoff || TIME_TRIGGER, true);
  }
}

function onVisibilityChange() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    void flush(true);
  }
}

function onPageHide() {
  void flush(true);
}

function ensureListeners() {
  if (!isClient() || listenersInstalled) return;
  listenersInstalled = true;
  window.addEventListener("pagehide", onPageHide);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
}

export async function flushNow(): Promise<void> {
  if (!isClient()) return;
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  await flush();
}

export function getQueueSize(): number {
  return queue.length;
}
