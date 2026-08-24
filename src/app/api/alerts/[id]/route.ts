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

  const { error } = await supabase.from("saved_product_alerts").delete().eq("id", id).eq("userId", user.id);
  if (error) {
    const msg = String(error.message ?? "");
    if (msg.includes("does not exist") || (error as unknown as { code?: string }).code === "42P01") return NextResponse.json({ ok: true });
    console.error("alerts DEL", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
