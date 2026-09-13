/** Supabase/PostgREST signals a missing table in two dialects depending on
 *  whether the RPC went through PostgREST (PGRST205, "Could not find the
 *  table ... in the schema cache") or hit Postgres directly (42P01,
 *  "relation ... does not exist"). Both mean "feature not provisioned"
 *  and must degrade to an empty list, not a 500. */
export function isMissingRelation(error: unknown): boolean {
  const e = error as { message?: string; code?: string } | null;
  if (!e) return false;
  if (e.code === "42P01" || e.code === "PGRST205") return true;
  const msg = String(e.message ?? "");
  return (
    msg.includes("does not exist") ||
    msg.includes("Could not find the table") ||
    msg.includes("relation")
  );
}
