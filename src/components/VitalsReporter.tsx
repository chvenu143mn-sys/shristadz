"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { flushVitals, reportWebVital, type VitalRating } from "@/lib/vitals";

type MetricName = "CLS" | "FCP" | "INP" | "LCP" | "TTFB";

const THRESHOLDS: Record<MetricName, [number, number]> = {
  LCP: [2500, 4000],
  CLS: [0.1, 0.25],
  INP: [200, 500],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

function rate(name: MetricName, value: number): VitalRating {
  const [good, poor] = THRESHOLDS[name];
  if (value <= good) return "good";
  if (value <= poor) return "needs-improvement";
  return "poor";
}

interface PerformanceEventTiming extends PerformanceEntry {
  processingStart: number;
  duration: number;
}

interface LayoutShiftEntry extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

function makeId(name: string, entryTime: number): string {
  return `${name}-${entryTime.toFixed(0)}-${Math.random().toString(36).slice(2, 9)}`;
}

function navType(): string {
  if (typeof performance === "undefined" || !performance.getEntriesByType) {
    return "navigate";
  }
  const nav = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  return nav?.type ?? "navigate";
}

function report(name: MetricName, value: number, entryTime: number, delta?: number): void {
  reportWebVital({
    name,
    value,
    rating: rate(name, value),
    delta: delta ?? value,
    id: makeId(name, entryTime),
    navigationType: navType(),
  });
}

function observeLCP(): void {
  let lastValue = -1;
  const emit = (entries: PerformanceEntry[]): void => {
    const last = entries[entries.length - 1];
    if (last && last.startTime !== lastValue) {
      lastValue = last.startTime;
      report("LCP", last.startTime, last.startTime);
    }
  };
  const po = new PerformanceObserver((list) => emit(list.getEntries()));
  po.observe({ type: "largest-contentful-paint", buffered: true });
  const flush = (): void => emit(po.takeRecords());
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  addEventListener("pagehide", flush);
}

function observeCLS(): void {
  let sessionValue = 0;
  let lastReported = 0;
  const emit = (): void => {
    const delta = sessionValue - lastReported;
    if (delta > 0) {
      const value = sessionValue;
      lastReported = sessionValue;
      report("CLS", value, performance.now(), delta);
    }
  };
  const po = new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as LayoutShiftEntry[]) {
      if (!entry.hadRecentInput) sessionValue += entry.value;
    }
  });
  po.observe({ type: "layout-shift", buffered: true });
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") emit();
  });
  addEventListener("pagehide", emit);
}

function observeINP(): void {
  let max = -1;
  const emit = (): void => {
    if (max >= 0) report("INP", max, performance.now());
  };
  try {
    const po = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceEventTiming[]) {
        if (entry.duration > max) max = entry.duration;
      }
    });
    po.observe({ type: "event", durationThreshold: 40, buffered: true } as PerformanceObserverInit);
  } catch {
    return;
  }
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") emit();
  });
  addEventListener("pagehide", emit);
}

function captureNavTimings(): void {
  try {
    const po = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformancePaintTiming[]) {
        if (entry.name === "first-contentful-paint") {
          report("FCP", entry.startTime, entry.startTime);
        }
      }
    });
    po.observe({ type: "paint", buffered: true });
  } catch {
    // paint timing unsupported
  }

  const nav = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  if (nav) {
    report("TTFB", nav.responseStart, nav.startTime);
  }
}

export function VitalsReporter(): null {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (typeof PerformanceObserver === "undefined") return;
    try {
      observeLCP();
    } catch {
      // unsupported
    }
    try {
      observeCLS();
    } catch {
      // unsupported
    }
    observeINP();
    try {
      captureNavTimings();
    } catch {
      // unsupported
    }

    const onHidden = (): void => {
      if (document.visibilityState === "hidden") flushVitals();
    };
    addEventListener("visibilitychange", onHidden);
    addEventListener("pagehide", flushVitals);
    return () => {
      removeEventListener("visibilitychange", onHidden);
      removeEventListener("pagehide", flushVitals);
    };
  }, []);

  useEffect(() => {
    if (lastPath.current !== null && lastPath.current !== pathname) flushVitals();
    lastPath.current = pathname;
  }, [pathname]);

  return null;
}
