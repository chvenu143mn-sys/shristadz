import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const to = request.nextUrl.searchParams.get("to");
  const productId = request.nextUrl.searchParams.get("productId");
  if (!to) return NextResponse.json({ error: "Missing to" }, { status: 400 });
  let dest: URL;
  try { dest = new URL(to); } catch { return NextResponse.json({ error: "Invalid to" }, { status: 400 }); }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } as never }));

  // add attribution
  dest.searchParams.set("src", "getnayi");
  dest.searchParams.set("aff_ref", productId ?? "direct");
  if (user?.id) dest.searchParams.set("uid", user.id.slice(0, 8));

  if (productId) {
    void (async () => {
      try {
        const { error } = await supabase.from("affiliate_clicks").insert({
          productId,
          userId: user?.id ?? null,
          destination: to,
          createdAt: new Date().toISOString(),
        });
        if (error) {
          const msg = String(error.message ?? "");
          if (msg.includes("does not exist") || (error as unknown as { code?: string }).code === "42P01") {
            await supabase.from("referral_events").insert({
              eventType: "affiliate_click",
              productId,
              userId: user?.id ?? null,
            });
          }
        }
      } catch {}
      try {
        await (supabase.rpc as unknown as (fn: string, args: Record<string, string>) => Promise<unknown>)("record_affiliate_click", { p_product_id: productId });
      } catch {}
    })();
  }

  return NextResponse.redirect(dest.toString(), 302);
}
