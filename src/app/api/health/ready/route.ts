import { NextResponse } from "next/server";
import { checkReadiness } from "@/lib/health";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const result = await checkReadiness({
    ping: async () => {
      const { error } = await supabase.from("AppSetting").select("value").limit(1);
      return { error };
    },
  });
  return NextResponse.json(result, {
    status: result.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
