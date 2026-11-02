import type { AnalyticsPayload } from "./derive";

export type Insight = { id: string; title: string; body: string; tone: "up" | "down" | "neutral" };

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Deterministic, threshold-gated observations over the derived payload.
 * Returns [] when the data cannot honestly support a claim  -  this never
 * invents filler copy, and every rule has a minimum-volume gate.
 */
export function buildInsights(p: AnalyticsPayload): Insight[] {
  const out: Insight[] = [];

  // R1: newest video's saves vs the mean saves of the other videos this period.
  const sorted = [...p.top].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const [newest, ...rest] = sorted;
  if (newest && rest.length >= 2) {
    const mean = rest.reduce((s, v) => s + v.saves, 0) / rest.length;
    if ((mean >= 2 || newest.saves >= 2) && mean > 0) {
      const ratio = newest.saves / mean;
      if (ratio >= 1.3 || ratio <= 0.7) {
        out.push({
          id: "top-video-saves",
          title:
            ratio >= 1.3
              ? "Your latest video is saving better than usual"
              : "Your latest video is getting fewer saves than usual",
          body: `"${newest.title}" has ${newest.saves} save${newest.saves === 1 ? "" : "s"}  -  ${round1(ratio)}× your average of ${round1(mean)} per video this period.`,
          tone: ratio >= 1.3 ? "up" : "down",
        });
      }
    }
  }

  // R2: outbound store clicks vs previous period (floor 5 events, ±10%).
  const nowClicks = p.totals.storeClicks ?? 0;
  const prevClicks = p.totals.prevStoreClicks ?? 0;
  if (prevClicks >= 5 || nowClicks >= 5) {
    if (prevClicks === 0 && nowClicks > 0) {
      out.push({
        id: "product-clicks",
        title: "Store clicks just started",
        body: `${nowClicks} store click${nowClicks === 1 ? "" : "s"} this period, up from none before.`,
        tone: "up",
      });
    } else if (prevClicks > 0) {
      const pct = Math.round(((nowClicks - prevClicks) / prevClicks) * 100);
      if (Math.abs(pct) >= 10) {
        out.push({
          id: "product-clicks",
          title: pct > 0 ? "Store clicks are climbing" : "Store clicks slipped",
          body: `${nowClicks} this period vs ${prevClicks} last period (${pct > 0 ? "+" : ""}${pct}%).`,
          tone: pct > 0 ? "up" : "down",
        });
      }
    }
  }

  // R3: completion change ≥10 points, both windows need ≥5 viewers.
  if (p.completion.current.viewers >= 5 && p.completion.prev.viewers >= 5) {
    const d = round1(p.completionPct - p.prevCompletionPct);
    if (Math.abs(d) >= 10) {
      out.push({
        id: "completion-shift",
        title: d > 0 ? "Viewers are watching further" : "Viewers are dropping off earlier",
        body: `Completion moved from ${p.prevCompletionPct}% to ${p.completionPct}% (${d > 0 ? "+" : ""}${d} points).`,
        tone: d > 0 ? "up" : "down",
      });
    }
  }

  // R4: best category by store clicks (≥2 categories with ≥10 views each,
  // winner needs ≥3 clicks and must actually beat the runner-up).
  const viable = p.categories.filter((c) => c.value >= 10);
  if (viable.length >= 2) {
    const ranked = [...viable].sort((a, b) => b.storeClicks - a.storeClicks);
    const [best, ...others] = ranked;
    const runnerUp = others.length > 0 ? others[0].storeClicks : 0;
    if (best.storeClicks >= 3 && best.storeClicks > runnerUp) {
      out.push({
        id: "best-category",
        title: `${best.label} content drives your store clicks`,
        body: `${best.storeClicks} store clicks from ${best.label} videos this period  -  your strongest category.`,
        tone: "up",
      });
    }
  }

  return out;
}
