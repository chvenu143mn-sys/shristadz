"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/utils/cn";

type VirtualListProps<T> = {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  rowKey: (item: T, index: number) => string;
  estimateSize?: number;
  overscan?: number;
  height?: number | string;
  className?: string;
  rowClassName?: string;
  onEndReached?: () => void;
  endReachedThreshold?: number;
};

export function VirtualList<T>({
  items,
  renderItem,
  rowKey,
  estimateSize = 44,
  overscan = 6,
  height = "100%",
  className,
  rowClassName,
  onEndReached,
  endReachedThreshold = 400,
}: VirtualListProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(0);
  const [sizes, setSizes] = useState<number[]>([]);
  const endFiredRef = useRef(false);
  const observersRef = useRef<Map<number, ResizeObserver>>(new Map());
  const rafRef = useRef(0);
  const pendingTopRef = useRef<number | null>(null);

  // Coalesce scroll events to one state update per frame: a fast fling can
  // fire dozens of scroll events per frame, each one re-rendering the list.
  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    pendingTopRef.current = e.currentTarget.scrollTop;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      if (pendingTopRef.current !== null) {
        setScrollTop(pendingTopRef.current);
        pendingTopRef.current = null;
      }
    });
  }, []);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    []
  );

  const offsets = useMemo(() => {
    const off: number[] = [0];
    for (let i = 0; i < items.length; i++) off.push(off[i] + (sizes[i] ?? estimateSize));
    return off;
  }, [items.length, sizes, estimateSize]);

  const total = offsets[items.length] ?? 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewportH(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const observers = observersRef.current;
    return () => {
      ro.disconnect();
      observers.forEach((o) => o.disconnect());
      observers.clear();
    };
  }, []);

  const startIndex = useMemo(() => {
    if (offsets.length < 2) return 0;
    let lo = 0;
    let hi = offsets.length - 2;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid + 1] <= scrollTop) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, lo - overscan);
  }, [offsets, scrollTop, overscan]);

  const endIndex = useMemo(() => {
    if (offsets.length < 2) return items.length;
    const bottom = scrollTop + viewportH;
    let lo = 0;
    let hi = offsets.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] < bottom) lo = mid + 1;
      else hi = mid;
    }
    return Math.min(items.length, lo + overscan + 1);
  }, [offsets, scrollTop, viewportH, items.length, overscan]);

  const measure = useCallback((el: HTMLDivElement | null, index: number) => {
    if (!el) {
      observersRef.current.get(index)?.disconnect();
      observersRef.current.delete(index);
      return;
    }
    const set = (h: number) =>
      setSizes((prev) => {
        if (prev[index] === h) return prev;
        const next = [...prev];
        next[index] = h;
        return next;
      });
    set(el.getBoundingClientRect().height);
    let obs = observersRef.current.get(index);
    if (obs) obs.disconnect();
    obs = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height;
      if (h) set(h);
    });
    observersRef.current.set(index, obs);
    obs.observe(el);
  }, []);

  useEffect(() => {
    if (!onEndReached) return;
    if (total - (scrollTop + viewportH) <= endReachedThreshold) {
      if (!endFiredRef.current) {
        endFiredRef.current = true;
        onEndReached();
      }
    } else {
      endFiredRef.current = false;
    }
  }, [scrollTop, viewportH, total, onEndReached, endReachedThreshold]);

  const visible = items.slice(startIndex, endIndex);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className={cn("overflow-y-auto", className)}
      style={{ height }}
    >
      <div role="list" className="relative w-full" style={{ height: total }}>
        {visible.map((item, i) => {
          const index = startIndex + i;
          return (
            <div
              key={rowKey(item, index)}
              role="listitem"
              ref={(el) => measure(el, index)}
              className={cn("absolute inset-x-0 top-0", rowClassName)}
              style={{ transform: `translateY(${offsets[index]}px)` }}
            >
              {renderItem(item, index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
