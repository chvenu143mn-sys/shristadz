const PAID_STATUSES = new Set(["ACTIVE", "PAST_DUE", "CANCELLED"]);

export function isPriorityCreator(
  plan: string | null | undefined,
  planStatus: string | null | undefined
): boolean {
  return (plan ?? "FREE") !== "FREE" && PAID_STATUSES.has(planStatus ?? "NONE");
}

export function sortByPriority<T>(
  rows: T[],
  priorityOf: (row: T) => boolean,
  createdAtOf: (row: T) => string
): T[] {
  return [...rows].sort((a, b) => {
    const pa = priorityOf(a) ? 1 : 0;
    const pb = priorityOf(b) ? 1 : 0;
    if (pa !== pb) return pb - pa;
    const ca = createdAtOf(a) ?? "";
    const cb = createdAtOf(b) ?? "";
    if (ca === cb) return 0;
    return ca < cb ? 1 : -1;
  });
}
