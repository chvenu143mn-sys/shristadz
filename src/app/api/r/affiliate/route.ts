import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAllowedProductUrl } from "@/lib/product-url";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

async function recordClick(to: string, productId: string | null) {
  if (!productId) return;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } as never }));

    const record = (async () => {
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
        await (supabase.rpc as unknown as (fn: string, args: Record<string, string>) => Promise<unknown>)(
          "record_product_click",
          { p_product_id: productId }
        );
      } catch {}
    })();

    // Bounded await: serverless can freeze before fire-and-forget runs.
    await Promise.race([record, new Promise((resolve) => setTimeout(resolve, 2500))]);
  } catch {}
}

function decorate(to: string, productId: string | null): URL | null {
  try {
    const dest = new URL(to);
    if (!isAllowedProductUrl(dest.toString())) return null;
    dest.searchParams.set("src", "getnayi");
    dest.searchParams.set("aff_ref", productId ?? "direct");
    return dest;
  } catch {
    return null;
  }
}

/**
 * GET — legacy redirect form (`/api/r/affiliate?to=…`). Still supported for
 * shared/bookmarked URLs and for `<a href>` usages. Prefer POST below: a
 * same-origin GET hop is what trapped store links inside the installed PWA
 * WebView, so in-app clicks now beacon via POST and open the store directly.
 */
export async function GET(request: NextRequest) {
  // H4: this route is unauthenticated and writes click rows, so it must be
  // rate limited. Without it a caller could inflate click counts (and the
  // earnings ledger) by looping the redirect.
  const limit = await rateLimit({ key: `affiliate:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const to = request.nextUrl.searchParams.get("to");
  const productId = request.nextUrl.searchParams.get("productId");
  if (!to) return NextResponse.json({ error: "Missing to" }, { status: 400 });

  const dest = decorate(to, productId);
  if (!dest) return NextResponse.json({ error: "Product link not allowed" }, { status: 400 });

  await recordClick(to, productId);
  return NextResponse.redirect(dest.toString(), 302);
}

/**
 * POST — tracking beacon. Records the click and returns the final URL as
 * JSON so the client can hand off to the system browser / native app
 * without ever navigating same-origin.
 */
export async function POST(request: NextRequest) {
  const limit = await rateLimit({ key: `affiliate:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  let to: string | null = null;
  let productId: string | null = null;
  try {
    const body = await request.json();
    to = typeof body?.to === "string" ? body.to : null;
    productId = typeof body?.productId === "string" ? body.productId : null;
  } catch {}

  if (!to) return NextResponse.json({ error: "Missing to" }, { status: 400 });

  const dest = decorate(to, productId);
  if (!dest) return NextResponse.json({ error: "Product link not allowed" }, { status: 400 });

  await recordClick(to, productId);
  return NextResponse.json(
    { url: dest.toString() },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}

