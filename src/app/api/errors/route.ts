import { NextResponse } from "next/server";
import { reportClientError } from "@/lib/error-reporting";
import { REQUEST_ID_HEADER } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const requestId = request.headers.get(REQUEST_ID_HEADER) ?? (typeof body.requestId === "string" ? body.requestId : undefined);
  void reportClientError({
    message: typeof body.message === "string" ? body.message : "Client error",
    stack: typeof body.stack === "string" ? body.stack : undefined,
    url: typeof body.url === "string" ? body.url : undefined,
  }, requestId).catch(() => {});
  return NextResponse.json({ ok: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
}
