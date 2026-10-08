export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VitalRating = "good" | "needs-improvement" | "poor";

interface VitalPayload {
  name?: unknown;
  value?: unknown;
  rating?: unknown;
  page?: unknown;
  [key: string]: unknown;
}

const MAX_BODY_BYTES = 8 * 1024;
const MAX_ITEMS = 20;
const CORE_WARN_NAMES = new Set(["INP", "LCP", "CLS"]);

function record(payload: VitalPayload): void {
  const name = typeof payload.name === "string" ? payload.name : "unknown";
  const rating: VitalRating =
    payload.rating === "good" ||
    payload.rating === "needs-improvement" ||
    payload.rating === "poor"
      ? payload.rating
      : "good";

  const line = JSON.stringify({
    scope: "web-vital",
    name,
    value: payload.value,
    rating,
    page: payload.page,
  });

  if (CORE_WARN_NAMES.has(name) && rating !== "good") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return Response.json({ ok: false }, { status: 413 });
    }
    body = JSON.parse(text);
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  const items = Array.isArray(body)
    ? body
    : typeof body === "object" && body !== null
      ? [body]
      : null;
  if (!items) return Response.json({ ok: false }, { status: 400 });

  for (const item of items.slice(0, MAX_ITEMS)) {
    if (typeof item !== "object" || item === null) continue;
    record(item as VitalPayload);
  }

  return new Response(null, { status: 204 });
}
