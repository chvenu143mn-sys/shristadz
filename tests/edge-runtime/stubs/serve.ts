/**
 * Stub for `https://deno.land/std@0.177.0/http/server.ts`.
 *
 * The real `serve()` hands the handler to the Edge runtime's HTTP listener. The
 * sender registers its handler exactly once, at module scope, so capturing it
 * here is all that is needed to invoke the REAL handler from a test.
 */
export type EdgeHandler = (req: Request) => Promise<Response>;

export function serve(handler: EdgeHandler): void {
  (globalThis as Record<string, unknown>).__edgeHandler = handler;
}

export default serve;
