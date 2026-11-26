/**
 * Bounded async mapping.
 *
 * The admin panel talks to Bunny Stream on the list/bulk paths: one API call
 * per video to resolve a signed playback URL or to confirm encoding finished.
 * `Promise.all` over 50 ids is 50 simultaneous upstream requests from one
 * serverless invocation — enough to trip Bunny's own limits and Vercel's
 * function timeout. This runs at most `limit` at a time while preserving the
 * input order.
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const width = Math.max(1, Math.min(limit, items.length));
  const results = new Array<R>(items.length);
  let next = 0;

  const workers = Array.from({ length: width }, async () => {
    while (true) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index]!, index);
    }
  });

  await Promise.all(workers);
  return results;
}
