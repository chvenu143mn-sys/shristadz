"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { videos } from "@/lib/mock/admin";
import { Play, Check, Trash2 } from "lucide-react";
import { cn } from "@/utils/cn";

const tabs = ["Videos", "Comments", "Users"] as const;

export default function ModerationPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Videos");
  const flagged = videos.filter((v) => v.status === "flagged");

  return (
    <>
      <PageHeader title="Moderation queue" description={`${flagged.length} items awaiting review`} />

      <div className="flex gap-1.5 pb-4">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-label font-medium transition-colors duration-state ease-calm",
              tab === t ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {t}
            {t === "Videos" && (
              <span className="ml-1.5 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-micro text-amber-400">{flagged.length}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "Videos" && (
        <div className="flex flex-col gap-3">
          {flagged.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4">
              <span className="flex h-20 w-14 shrink-0 items-center justify-center rounded-rsm bg-gradient-to-b from-white/12 to-white/4">
                <Play size={18} className="text-ink-2" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{v.caption}</p>
                <p className="pt-0.5 text-label text-ink-2">{v.creator} · {v.views} views</p>
                <div className="flex items-center gap-2 pt-2">
                  <StatusBadge status="flagged" />
                  <span className="text-micro text-ink-3">{v.flagReason} · {v.reportCount} reports</span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm">
                  <Check size={15} /> Approve
                </Button>
                <Button variant="ghost" size="sm" className="text-like hover:text-like">
                  <Trash2 size={15} /> Remove
                </Button>
              </div>
            </div>
          ))}
          {flagged.length === 0 && (
            <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">
              Queue is clear. Nice work.
            </p>
          )}
        </div>
      )}

      {tab === "Comments" && (
        <div className="flex flex-col gap-3">
          {[
            { text: "This is a scam, do not buy from this creator!", author: "@rohanm", reason: "Hate speech", reports: 6 },
            { text: "DM me for cheap duplicates", author: "@nikhilb", reason: "Spam", reports: 14 },
          ].map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4">
              <div className="min-w-0 flex-1">
                <p className="text-label text-ink">&ldquo;{c.text}&rdquo;</p>
                <p className="pt-1 text-micro text-ink-3">{c.author} · {c.reason} · {c.reports} reports</p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm"><Check size={15} /> Keep</Button>
                <Button variant="ghost" size="sm" className="text-like hover:text-like"><Trash2 size={15} /> Delete</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "Users" && (
        <div className="flex flex-col gap-3">
          {[
            { handle: "@nikhilb", reason: "Repeated spam links", strikes: 3 },
            { handle: "@priyanair", reason: "Scam storefront reports", strikes: 2 },
          ].map((u, i) => (
            <div key={i} className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{u.handle}</p>
                <p className="pt-0.5 text-micro text-ink-3">{u.reason} · {u.strikes} strikes</p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm">Warn</Button>
                <Button variant="ghost" size="sm" className="text-like hover:text-like">Suspend</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
