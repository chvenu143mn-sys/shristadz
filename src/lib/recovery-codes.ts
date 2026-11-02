import "server-only";
import { createHash, randomBytes } from "node:crypto";

export type RecoveryCode = {
  h: string;
  usedAt: string | null;
};

const CODE_COUNT = 8;
const CODE_BYTES = 10;

function hash(code: string): string {
  return createHash("sha256").update(code.normalize("NFKC")).digest("hex");
}

function generateOne(): string {
  return randomBytes(CODE_BYTES).toString("base64url");
}

export function generateRecoveryCodes(): { plaintext: string[]; stored: RecoveryCode[] } {
  const plaintext: string[] = [];
  const stored: RecoveryCode[] = [];
  for (let i = 0; i < CODE_COUNT; i++) {
    const code = generateOne();
    plaintext.push(code);
    stored.push({ h: hash(code), usedAt: null });
  }
  return { plaintext, stored };
}

export function hashRecoveryCode(code: string): string {
  return hash(code.trim());
}

export function findUnusedIndex(stored: RecoveryCode[], codeHash: string): number {
  for (let i = 0; i < stored.length; i++) {
    if (stored[i].h === codeHash && stored[i].usedAt === null) return i;
  }
  return -1;
}
