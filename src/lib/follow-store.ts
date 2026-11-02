/**
 * Module-level follow state shared across all feed surfaces.
 *
 * Exists because the feed client remounts on every For You ↔ Following tab
 * switch (`<FeedContent key={initialTab}>`), which destroyed the optimistic
 * `creatorOverrides` state in useFeedInteractions and made the Follow button
 * flip back to its stale server value until a later refetch corrected it.
 *
 * The store survives React unmounts (module scope), so follow state written on
 * one mount is read on the next. Server data reconciles it:
 *  - `seedFollowStore` ingests server payloads (fresh truth wins per creator,
 *    but never while a toggle for that creator is still in flight)
 *  - optimistic toggles write through the store
 *  - API responses confirm/correct optimistic values
 */

export type FollowRecord = { following: boolean; followerCount: number };

const store = new Map<string, FollowRecord>();
const pending = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeFollow(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function getFollow(creatorId: string): FollowRecord | undefined {
  return store.get(creatorId);
}

/**
 * Ingest server truth for a batch of creators. Called with every feed payload
 * so the store stays reconciled with the server. Creators with an in-flight
 * optimistic toggle are skipped  -  the pending API response owns their value.
 */
export function seedFollowStore(
  entries: Array<{ creatorId: string; following: boolean; followerCount?: number }>
) {
  let changed = false;
  for (const { creatorId, following, followerCount } of entries) {
    if (pending.has(creatorId)) continue;
    const prev = store.get(creatorId);
    const nextCount = followerCount ?? prev?.followerCount ?? 0;
    if (!prev || prev.following !== following || prev.followerCount !== nextCount) {
      store.set(creatorId, { following, followerCount: nextCount });
      changed = true;
    }
  }
  if (changed) emit();
}

/**
 * Optimistic toggle write-through. Marks the creator as pending until the API
 * responds, so stale server payloads cannot overwrite the optimistic value.
 * Returns the next value so the caller can use it for the API call.
 */
export function setFollowOptimistic(
  creatorId: string,
  next: boolean,
  currentFollowerCount: number
): FollowRecord {
  const record = {
    following: next,
    followerCount: Math.max(0, currentFollowerCount + (next ? 1 : -1)),
  };
  store.set(creatorId, record);
  pending.add(creatorId);
  emit();
  return record;
}

/**
 * Server-confirmed value (API responded). Clears pending so later server
 * payloads can reconcile normally.
 */
export function setFollowConfirmed(creatorId: string, following: boolean, followerCount?: number) {
  const prev = store.get(creatorId);
  store.set(creatorId, {
    following,
    followerCount: followerCount ?? prev?.followerCount ?? 0,
  });
  pending.delete(creatorId);
  emit();
}

/** API failed / unauthorized  -  restore the pre-toggle value. */
export function setFollowReverted(creatorId: string, following: boolean, followerCount: number) {
  store.set(creatorId, { following, followerCount });
  pending.delete(creatorId);
  emit();
}

export function __resetFollowStoreForTests() {
  store.clear();
  pending.clear();
  listeners.clear();
}
