import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { dailyActiveUsers, topCategories, topVideos } from "@/lib/mock/admin";

export default function AnalyticsPage() {
  const max = Math.max(...dailyActiveUsers);
  return (
    <>
      <PageHeader title="Analytics" description="Platform usage over the last 14 days" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Daily active users" value="52.4K" delta="+18% vs last week" up />
        <StatCard label="Watch time" value="11.2M min" delta="+9% vs last week" up />
        <StatCard label="Product tag taps" value="342K" delta="+23% vs last week" up />
        <StatCard label="New signups" value="6.8K" delta="-3% vs last week" />
      </div>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
        <h2 className="pb-4 text-body font-semibold text-ink">Daily active users</h2>
        <div className="flex h-36 items-end gap-1.5">
          {dailyActiveUsers.map((v, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-rsm bg-accent/70"
              style={{ height: `${Math.round((v / max) * 100)}%` }}
              title={`${v}K DAU`}
            />
          ))}
        </div>
        <div className="flex justify-between pt-1.5 text-[10px] text-ink-3">
          <span>14 days ago</span>
          <span>Today</span>
        </div>
      </section>

      <div className="grid gap-4 pt-4 lg:grid-cols-2">
        <section className="rounded-rmd border border-line bg-surface p-4">
          <h2 className="pb-4 text-body font-semibold text-ink">Top categories</h2>
          <ul className="flex flex-col gap-3">
            {topCategories.map((cat) => (
              <li key={cat.name}>
                <div className="flex items-center justify-between pb-1 text-label">
                  <span className="text-ink">{cat.name}</span>
                  <span className="text-ink-2">{cat.share}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                  <div className="h-full rounded-full bg-accent/80" style={{ width: `${cat.share}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-rmd border border-line bg-surface p-4">
          <h2 className="pb-3 text-body font-semibold text-ink">Top videos</h2>
          <ul className="flex flex-col">
            {topVideos.map((video, i) => (
              <li key={i} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                <span className="w-5 text-center text-micro font-semibold text-ink-3">{i + 1}</span>
                <p className="flex-1 truncate text-label text-ink">{video.caption}</p>
                <span className="text-micro text-ink-2">{video.creator}</span>
                <span className="text-micro font-semibold text-ink">{video.views}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
