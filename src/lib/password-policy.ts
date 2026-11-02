/**
 * Password policy  -  the single source of truth for what a Getnayi password
 * must satisfy, shared by client checklists/pre-validation and server-side
 * error mapping.
 *
 * The Supabase (GoTrue) project policy requires ALL FOUR character classes
 * (kept deliberately, product decision 2026-10-01); the app requires 8-128
 * characters. The checklist mirrors exactly that so users always see which
 * rule is unmet instead of a raw provider message.
 */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/**
 * Blocklist of guessable passwords, enforced identically on signup, reset,
 * and change (client pre-check + server action). Previously this lived only
 * in the reset-password page, so `Password123!` passed signup but failed
 * reset. Keep client and server in sync via this single set.
 */
const COMMON_PASSWORDS = new Set([
  "password",
  "password123",
  "12345678",
  "123456789",
  "12345678910",
  "qwerty123",
  "letmein2024",
  "iloveyou1",
  "admin12345",
  "welcome123",
]);

export function isCommonPassword(pw: string): boolean {
  return COMMON_PASSWORDS.has(pw.toLowerCase());
}

export const COMMON_PASSWORD_ERROR = "That password is too common. Try something less guessable.";

export type PasswordRule = {
  id: "length" | "upper" | "lower" | "digit" | "symbol" | "max";
  label: string;
  test: (pw: string) => boolean;
};

export const PASSWORD_RULES: PasswordRule[] = [
  { id: "length", label: `At least ${PASSWORD_MIN} characters`, test: (pw) => pw.length >= PASSWORD_MIN },
  { id: "upper", label: "An uppercase letter", test: (pw) => /[A-Z]/.test(pw) },
  { id: "lower", label: "A lowercase letter", test: (pw) => /[a-z]/.test(pw) },
  { id: "digit", label: "A number", test: (pw) => /\d/.test(pw) },
  { id: "symbol", label: "A symbol, like ! @ # ?", test: (pw) => /[^A-Za-z0-9]/.test(pw) },
  { id: "max", label: `Up to ${PASSWORD_MAX} characters`, test: (pw) => pw.length <= PASSWORD_MAX },
];

const RULE_ERRORS: Record<PasswordRule["id"], string> = {
  length: `Use at least ${PASSWORD_MIN} characters.`,
  upper: "Add an uppercase letter.",
  lower: "Add a lowercase letter.",
  digit: "Add a number.",
  symbol: "Add a symbol, like ! @ # ?.",
  max: `Use at most ${PASSWORD_MAX} characters.`,
};

export type ChecklistItem = { id: PasswordRule["id"]; label: string; ok: boolean };

export function passwordChecklist(pw: string): ChecklistItem[] {
  return PASSWORD_RULES.map((rule) => ({ id: rule.id, label: rule.label, ok: rule.test(pw) }));
}

export function passwordPasses(pw: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(pw));
}

/** First unmet rule as a clean, human sentence  -  null when the password passes. */
export function firstUnmetRule(pw: string): string | null {
  const failing = PASSWORD_RULES.find((rule) => !rule.test(pw));
  return failing ? RULE_ERRORS[failing.id] : null;
}

/**
 * Maps raw provider (GoTrue) password-policy errors to clean app copy.
 * Live example of what this hides (Supabase weak_password, 2026-10-01):
 *   "Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz,
 *    ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789, !@#$%^&*()_+-=[]{};'\:\"|<>?,./`~."
 * Returns null for anything unrecognised so callers keep their own fallback.
 */
export function friendlyAuthError(message: string): string | null {
  const m = message.toLowerCase();
  if (m.includes("should contain at least one character of each") || m.includes("weak_password") || m.includes("password is too weak")) {
    return `Use at least ${PASSWORD_MIN} characters with an uppercase letter, a lowercase letter, a number, and a symbol.`;
  }
  if (m.includes("password should be at least") || m.includes("password must be at least")) {
    return `Use at least ${PASSWORD_MIN} characters.`;
  }
  if (m.includes("password should be at most") || m.includes("password must be at most") || m.includes("password is too long")) {
    return `Use at most ${PASSWORD_MAX} characters.`;
  }
  if (m.includes("been used before") || m.includes("has appeared in a data breach") || m.includes("found in a data breach")) {
    return "You've used this password before here  -  or it's publicly exposed. Choose a different one.";
  }
  return null;
}
