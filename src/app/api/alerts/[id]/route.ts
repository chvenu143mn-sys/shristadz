import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const lim = await rateLimit({ key: `alerts:del:${ipKey(request)}`, limit: 20, windowMs: 60_000 });
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("saved_product_alerts")
    .delete()
    .eq("id", id as unknown as number)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    const msg = String(error.message ?? "");
    const code = (error as { code?: string }).code;
    const missing =
      code === "PGRST204" ||
      code === "42703" ||
      code === "42P01" ||
      msg.includes("Could not find the") ||
      msg.includes("does not exist");
    if (missing) return NextResponse.json({ ok: true });
    console.error("alerts DEL", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(null, { status: 204 });
}
