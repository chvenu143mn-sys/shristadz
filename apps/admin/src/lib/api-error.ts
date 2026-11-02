import { NextResponse } from "next/server";

export function adminError(request: Request, message: string, status: number): NextResponse {
  const requestId = crypto.randomUUID();
  console.error(`[admin-error] ${request.method} ${new URL(request.url).pathname} ${status} ${requestId} ${message}`);
  return NextResponse.json({ error: message, requestId }, { status });
}
