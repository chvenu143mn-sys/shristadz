import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  // Real DB sizes via pg_database_size and table sizes
  let dbSize = " - ";
  let tables: Array<{ label: string; bytes: number }> = [];
  try {
    const { data } = await admin.rpc("get_storage_stats" as any);
    if (data) {
      dbSize = (data as any).dbSize ?? " - ";
      tables = (data as any).tables ?? [];
    }
  } catch {
    // Storage stats are advisory: leave dbSize and tables at their defaults rather than 500ing the panel.
  }
  // Fallback: count based sizes
  if (tables.length === 0) {
    const [{ count: vids }, { count: users }, { count: events }] = await Promise.all([
      admin.from("Video").select("id", { count: "exact", head: true }),
      admin.from("User").select("id", { count: "exact", head: true }),
      admin.from("interaction_events").select("id", { count: "exact", head: true }),
    ]);
    tables = [
      { label: "Videos", bytes: (vids ?? 0) * 1024 * 50 },
      { label: "Users", bytes: (users ?? 0) * 1024 * 2 },
      { label: "Events", bytes: (events ?? 0) * 256 },
    ];
    const total = tables.reduce((s, t) => s + t.bytes, 0);
    dbSize = `${(total / 1024 / 1024).toFixed(2)} MB`;
  }

  // Bunny check: truthfully report configured vs not-configured from the env the
  // app actually reads. No pull zone? No claim of one.
  const bunnyHost = process.env.BUNNY_STREAM_CDN_HOSTNAME;
  const bunny = {
    configured: Boolean(bunnyHost),
    host: bunnyHost ?? null,
  };

  return NextResponse.json({ dbSize, tables, bunny });
}
