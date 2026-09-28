export type InteractionEvent = {
  type: "view" | "like" | "save" | "share" | "comment" | "follow" | "progress" | "weekly_click" | "landing_view" | "product_open" | "store_click" | "profile_visit" | "product_impression" | "coupon_copy";
  targetId: string;
  meta?: Record<string, unknown>;
  at: number;
};

const MAX_QUEUE = 100;
const SIZE_TRIGGER = 20;
const TIME_TRIGGER = 5000;
const ENDPOINT = "/api/events/batch";

let queue: InteractionEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
let listenersInstalled = false;
let retriedBatch: InteractionEvent[] | null = null;

function isClient(): boolean {
  return typeof window !== "undefined";
}

function scheduleTimer() {
  if (!isClient() || timer !== null) return;
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, TIME_TRIGGER);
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
  return JSON.stringify({ events });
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
  try {
    const ok = await postBatch(batch, useBeacon);
    if (!ok) {
      if (retriedBatch === batch) {
        retriedBatch = null;
        return;
      }
      retriedBatch = batch;
      for (let i = batch.length - 1; i >= 0; i--) {
        if (queue.length >= MAX_QUEUE) queue.shift();
        queue.unshift(batch[i]);
      }
      const retry = batch;
      retriedBatch = retry;
      const ok2 = await postBatch(retry, false);
      if (ok2) {
        retriedBatch = null;
      } else {
        queue = queue.filter((ev) => !retry.includes(ev));
        retriedBatch = null;
      }
    } else {
      retriedBatch = null;
    }
  } finally {
    flushing = false;
    if (queue.length > 0) scheduleTimer();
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
