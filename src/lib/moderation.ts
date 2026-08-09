import { createHash } from "node:crypto";
import { createRateLimitStore } from "./rate-limit-store";

const store = createRateLimitStore();

const SPAM_PHRASES = [
  "buy now",
  "free gift",
  "free vip",
  "win a prize",
  "winner",
  "earn money",
  "earn rs",
  "crypto",
  "bonus",
  "click here",
  "dm me",
  "follow for follow",
  "f4f",
  "whatsapp",
  "telegram",
] as const;

const SPAM_URL_PATTERN = /\bhttps?:\/\/[^\s<>]+/gi;

export interface SpamCheck {
  hasUrl: boolean;
  matchedPhrases: string[];
}

export function isSpamText(text: string): SpamCheck {
  const lower = text.toLowerCase();
  const matchedPhrases = SPAM_PHRASES.filter((p) => lower.includes(p));
  return { hasUrl: SPAM_URL_PATTERN.test(text), matchedPhrases };
}

const SHADOWBAN_WINDOW_MS = 24 * 3600_000;
const SHADOWBAN_LIMIT = 2;
const COOLDOWN_MS = 5000;
const SPAM_WINDOW_MS = 3600_000;

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function setShadowBanned(userId: string): Promise<void> {
  await store.consume(`mod:shadowban:${userId}`, SHADOWBAN_LIMIT, SHADOWBAN_WINDOW_MS);
}

export async function isShadowBanned(userId: string): Promise<boolean> {
  const res = await store.consume(`mod:shadowban:${userId}`, SHADOWBAN_LIMIT, SHADOWBAN_WINDOW_MS);
  return !res.ok;
}

export async function isCommentCooldown(userId: string, text: string): Promise<boolean> {
  const key = `mod:cd:${userId}:${hash(text).slice(0, 24)}`;
  const res = await store.consume(key, 1, COOLDOWN_MS);
  return !res.ok;
}

export async function bumpSpamCounter(userId: string): Promise<boolean> {
  const res = await store.consume(`mod:spam:${userId}`, SHADOWBAN_LIMIT, SPAM_WINDOW_MS);
  return !res.ok;
}
