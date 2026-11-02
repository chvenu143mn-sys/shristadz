"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, Flag, Video } from "lucide-react";

type InboxItem = {
  kind: "report" | "video";
  id: string;
  label: string;
  date: string;
};

type InboxData = {
  counts: { reports: number; flagged: number; total: number };
  items: InboxItem[];
};

export function AdminBell() {
  const [data, setData] = useState<InboxData | null>(null);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/inbox", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as InboxData;
        if (alive && json && typeof json.counts === "object") setData(json);
      } catch {
        // keep last known data
      }
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const total = data?.counts.total ?? 0;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={total > 0 ? `Inbox: ${total} items need attention` : "Inbox"}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-rsm border border-line bg-surface text-ink-3 transition-colors hover:border-line-strong hover:text-ink"
      >
        <Bell size={15} />
        {total > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold leading-none text-white">
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-nav w-80 rounded-rsm border border-line bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <span className="text-label font-medium text-ink">Needs attention</span>
            <span className="text-micro text-ink-3">{total} open</span>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {data && data.items.length > 0 ? (
              data.items.map((item) => (
                <Link
                  key={`${item.kind}-${item.id}`}
                  href={item.kind === "report" ? `/reports/${item.id}` : "/moderation"}
                  onClick={() => setOpen(false)}
                  className="flex items-start gap-2.5 border-b border-line px-3 py-2.5 last:border-b-0 hover:bg-bg"
                >
                  {item.kind === "report" ? (
                    <Flag size={14} className="mt-0.5 shrink-0 text-ink-3" />
                  ) : (
                    <Video size={14} className="mt-0.5 shrink-0 text-ink-3" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label text-ink">{item.label}</span>
                    <span className="block text-micro text-ink-3">
                      {item.kind === "report" ? "Report" : "Flagged video"}
                      {item.date ? ` · ${item.date}` : ""}
                    </span>
                  </span>
                </Link>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-label text-ink-3">
                {data ? "All clear  -  nothing waiting." : "Loading…"}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-line px-3 py-2">
            <Link
              href="/reports"
              onClick={() => setOpen(false)}
              className="text-micro font-medium text-accent hover:underline"
            >
              All reports
            </Link>
            <Link
              href="/moderation"
              onClick={() => setOpen(false)}
              className="text-micro font-medium text-accent hover:underline"
            >
              Moderation queue
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
