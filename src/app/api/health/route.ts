export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json(
    { ok: true, service: "getnayi", time: new Date().toISOString() },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
