export const HASHTAG_REGEX = /#[\w\u00C0-\u024F\u1E00-\u1EFF]+/g;

const MAX_HASHTAG_LENGTH = 100;

export function validateHashtag(tag: string): boolean {
  const cleaned = stripHash(tag);
  if (cleaned.length === 0 || cleaned.length > MAX_HASHTAG_LENGTH) return false;
  return /^[\w\u00C0-\u024F\u1E00-\u1EFF]+$/.test(cleaned);
}

export function normalizeHashtag(tag: string): string {
  return stripHash(tag).toLowerCase();
}

// Trim BEFORE dropping the marker: " #beauty " must behave like "#beauty",
// otherwise a stray leading space makes the "#" survive and validation fail.
function stripHash(tag: string): string {
  return tag.trim().replace(/^#/, "").trim();
}

export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(HASHTAG_REGEX);
  if (!matches) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const lower = m.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(m.slice(1));
    }
  }
  return result;
}

export function parseHashtags(text: string): Array<{ type: "text" | "hashtag"; value: string; tag?: string }> {
  if (!text) return [{ type: "text", value: "" }];
  const parts: Array<{ type: "text" | "hashtag"; value: string; tag?: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(HASHTAG_REGEX, "g");
  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: "hashtag", value: match[0], tag: match[0].slice(1) });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", value: text.slice(lastIndex) });
  }
  if (parts.length === 0) parts.push({ type: "text", value: text });
  return parts;
}

export function highlightMatch(
  text: string,
  query: string
): Array<{ text: string; match: boolean }> {
  if (!text || !query || !query.trim()) {
    return [{ text: text || "", match: false }];
  }
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const result: Array<{ text: string; match: boolean }> = [];
  let lastIndex = 0;
  let idx: number;
  while ((idx = lower.indexOf(q, lastIndex)) !== -1) {
    if (idx > lastIndex) {
      result.push({ text: text.slice(lastIndex, idx), match: false });
    }
    result.push({ text: text.slice(idx, idx + query.length), match: true });
    lastIndex = idx + query.length;
  }
  if (lastIndex < text.length) {
    result.push({ text: text.slice(lastIndex), match: false });
  }
  return result.length > 0 ? result : [{ text, match: false }];
}

export function suggestHashtags(
  query: string,
  localTrending: string[],
  limit: number = 8
): string[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed || localTrending.length === 0) return [];

  // Match: starts with the typed text, or contains it.
  // Sort: localTrending priority first (index 0 = highest), then alphabetical.
  const matches = localTrending
    .filter((tag) => {
      const t = tag.toLowerCase();
      return t.startsWith(trimmed) || t.includes(trimmed);
    })
    .sort((a, b) => {
      const ai = localTrending.indexOf(a);
      const bi = localTrending.indexOf(b);
      if (ai !== bi) return ai - bi;
      return a.localeCompare(b);
    });

  return matches.slice(0, limit);
}
