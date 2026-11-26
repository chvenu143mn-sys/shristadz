/**
 * Pager bookkeeping for the review queue.
 *
 * The queue is cursor-paged (see review-cursor.ts), and every action a
 * moderator takes removes a row from the underlying set. That leaves one state
 * offset paging used to absorb for free and a cursor cannot: an operator can
 * judge every row on the page they are looking at. The next fetch then asks
 * for "strictly after the last row of the now-empty page" and gets nothing
 * back, which carries no next cursor -- so the response says "no more pages"
 * while earlier pages may still hold unreviewed rows, and the pager dead-ends
 * on a blank list.
 *
 * A cursor only proves there is nothing AFTER it. Nothing is ever provably
 * after the head, so the head is the one position that is always well defined:
 * an empty slice past page 1 sends the operator back there.
 *
 * Pure on purpose -- the offset arithmetic is where off-by-one bugs live, so
 * it is testable without a DOM.
 */

/** Rows requested per page. Kept here so the label and the request agree. */
export const PAGE_SIZE = 50;

/**
 * Which cursor a page number maps to. Page 1 has no cursor (the head), page N
 * uses the cursor stored when Next moved past page N-1. Clamped so a page
 * number left behind by a shrinking stack still resolves to a real entry.
 */
export function pageIndexFor(page: number, cursors: readonly (string | null)[]): number {
  return Math.max(0, Math.min(page, cursors.length) - 1);
}

/**
 * Record the cursor that leads to the next page. Anything previously stored
 * ahead of `page` is dropped: going Next from a page the operator returned to
 * starts a new forward branch, and stale cursors would describe a window that
 * no longer follows the rows on screen.
 */
export function pushCursor(
  cursors: readonly (string | null)[],
  page: number,
  cursor: string
): Array<string | null> {
  const next = cursors.slice(0, page);
  next[page] = cursor;
  return next;
}

/**
 * True when the page the operator is actually looking at came back empty even
 * though it was reached through a cursor. Scoped to the active tab on purpose:
 * the other tab finishing its list is a normal end-of-queue, not a reason to
 * yank someone away from where they are.
 */
export function shouldReturnToHead(pageIndex: number, rowCount: number): boolean {
  if (pageIndex <= 0) return false;
  return rowCount === 0;
}
