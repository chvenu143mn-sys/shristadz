import { NextRequest, NextResponse } from "next/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isKnownMarketplace, parseStore, sanitizeProductUrl } from "@/lib/product-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ip = ipKey(request);
  const rl = await rateLimit({ key: `check-url:${ip}`, limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const raw = request.nextUrl.searchParams.get("url") ?? "";
  const clean = sanitizeProductUrl(raw.trim());

  try {
    if (!clean) throw new Error("invalid");
    const { protocol } = new URL(clean);
    if (protocol !== "https:") throw new Error("insecure");
    if (!isKnownMarketplace(clean)) throw new Error("marketplace");
  } catch {
    const message = (() => {
      try {
        if (!clean) return "Link could not be read.";
        const { protocol } = new URL(clean);
        if (protocol !== "https:") return "Product links must use https://";
        return "Link must point to an approved marketplace such as Amazon, Flipkart, Myntra, or Nykaa.";
      } catch {
        return "Link could not be read.";
      }
    })();
    return NextResponse.json({ data: { ok: false, message } }, { status: 200 });
  }

  return NextResponse.json({
    data: {
      ok: true,
      url: clean,
      store: parseStore(clean),
      checkedAt: new Date().toISOString(),
    },
  });
}
