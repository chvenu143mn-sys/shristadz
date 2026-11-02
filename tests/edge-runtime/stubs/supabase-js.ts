/**
 * Stub for `https://esm.sh/@supabase/supabase-js@2`.
 *
 * `createClient` is called INSIDE the handler (not at module scope), once per
 * request. Delegating to a factory the test installs on globalThis means each
 * request gets a fresh recording client, and the test controls every response.
 */
export interface StubClient {
  from(table: string): unknown;
  rpc(fn: string, args: Record<string, unknown>): unknown;
}

type Factory = (url?: string, key?: string) => StubClient;

export function createClient(url?: string, key?: string): StubClient {
  const factory = (globalThis as Record<string, unknown>).__supabaseFactory as Factory | undefined;
  if (!factory) throw new Error("test did not install __supabaseFactory");
  return factory(url, key);
}

export default { createClient };
