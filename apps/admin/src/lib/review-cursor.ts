/**
 * Keyset cursors for the review queue.
 *
 * The queue is ordered `(riskScore desc, createdAt asc, id asc)` and every
 * action a moderator takes removes a row from it, so offset paging (`page=N`)
 * shifts the window under them: approving one video makes the next page skip
 * one. A cursor pins the last row of the page actually shown, and the next
 * request asks for "strictly after this tuple", which cannot skip or repeat.
 *
 * `createdAt` and `id` come from our own PostgREST response and are pasted
 * straight into a PostgREST `or()` filter, so they are strictly validated
 * here — an unvalidated value would be filter injection.
 */
export type VideoCursor = {
  riskScore: number;
  createdAt: string;
  id: string;
};

export type ReportCursor = {
  createdAt: string;
  id: string;
};

export type CursorParse<T> = { ok: true; value: T | null } | { ok: false };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// PostgREST serialises timestamptz with or without a zone offset.
const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})?$/;
const MAX_CURSOR_LENGTH = 512;

function encode(value: VideoCursor | ReportCursor): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decode(raw: string): unknown {
  if (raw.length > MAX_CURSOR_LENGTH) return null;
  return JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
}

function isVideoCursor(value: unknown): value is VideoCursor {
  if (!value || typeof value !== "object") return false;
  const cursor = value as Record<string, unknown>;
  return (
    typeof cursor.riskScore === "number" &&
    Number.isInteger(cursor.riskScore) &&
    cursor.riskScore >= 0 &&
    cursor.riskScore <= 100 &&
    typeof cursor.createdAt === "string" &&
    TIMESTAMP_RE.test(cursor.createdAt) &&
    typeof cursor.id === "string" &&
    UUID_RE.test(cursor.id)
  );
}

function isReportCursor(value: unknown): value is ReportCursor {
  if (!value || typeof value !== "object") return false;
  const cursor = value as Record<string, unknown>;
  return (
    typeof cursor.createdAt === "string" &&
    TIMESTAMP_RE.test(cursor.createdAt) &&
    typeof cursor.id === "string" &&
    UUID_RE.test(cursor.id)
  );
}

function parse<T>(raw: string | null, guard: (value: unknown) => value is T): CursorParse<T> {
  if (!raw) return { ok: true, value: null };
  try {
    const decoded = decode(raw);
    return guard(decoded) ? { ok: true, value: decoded } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function parseVideoCursor(raw: string | null): CursorParse<VideoCursor> {
  return parse(raw, isVideoCursor);
}

export function parseReportCursor(raw: string | null): CursorParse<ReportCursor> {
  return parse(raw, isReportCursor);
}

export function encodeVideoCursor(cursor: VideoCursor): string {
  return encode(cursor);
}

export function encodeReportCursor(cursor: ReportCursor): string {
  return encode(cursor);
}

/** Rows strictly after the queue cursor, in `(riskScore desc, createdAt asc, id asc)` order. */
export function videoAfterFilter(cursor: VideoCursor): string {
  const { riskScore, createdAt, id } = cursor;
  return [
    `riskScore.lt.${riskScore}`,
    `and(riskScore.eq.${riskScore},createdAt.gt.${createdAt})`,
    `and(riskScore.eq.${riskScore},createdAt.eq.${createdAt},id.gt.${id})`,
  ].join(",");
}

/** Rows strictly before the queue cursor (nearest predecessor when read in reverse). */
export function videoBeforeFilter(cursor: VideoCursor): string {
  const { riskScore, createdAt, id } = cursor;
  return [
    `riskScore.gt.${riskScore}`,
    `and(riskScore.eq.${riskScore},createdAt.lt.${createdAt})`,
    `and(riskScore.eq.${riskScore},createdAt.eq.${createdAt},id.lt.${id})`,
  ].join(",");
}

/** Rows strictly after the open-report cursor, in `(createdAt desc, id desc)` order. */
export function reportAfterFilter(cursor: ReportCursor): string {
  const { createdAt, id } = cursor;
  return `createdAt.lt.${createdAt},and(createdAt.eq.${createdAt},id.lt.${id})`;
}
