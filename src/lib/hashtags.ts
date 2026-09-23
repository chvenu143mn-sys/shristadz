export const HASHTAG_REGEX = /#[\w\u00C0-\u024F\u1E00-\u1EFF]+/g;

const MAX_HASHTAG_LENGTH = 100;

export function validateHashtag(tag: string): boolean {
  const cleaned = tag.replace(/^#/, "").trim();
  if (cleaned.length === 0 || cleaned.length > MAX_HASHTAG_LENGTH) return false;
  return /^[\w\u00C0-\u024F\u1E00-\u1EFF]+$/.test(cleaned);
}

export function normalizeHashtag(tag: string): string {
  return tag.replace(/^#/, "").trim().toLowerCase();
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
