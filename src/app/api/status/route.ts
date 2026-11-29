import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPublicStatus } from "@/lib/status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const status = await getPublicStatus({
    maintenance: process.env.MAINTENANCE_MODE === "true",
    ready: async () => {
      const { error } = await supabase.from("AppSetting").select("value").limit(1);
      return { ok: !error, checks: { db: { ok: !error } } };
    },
  });
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
