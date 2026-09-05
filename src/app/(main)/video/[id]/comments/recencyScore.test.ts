import { describe, it, expect, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'v1' }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const { recencyScore } = await import('./CommentsClient');

describe('recencyScore', () => {
  it('ranks now highest', () => {
    expect(recencyScore('now')).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('handles minutes, hours, days', () => {
    expect(recencyScore('5m')).toBe(-300);
    expect(recencyScore('2h')).toBe(-7200);
    expect(recencyScore('3d')).toBe(-259200);
  });

  it('handles weeks, months, years', () => {
    expect(recencyScore('2w')).toBe(-1209600);
    expect(recencyScore('3mo')).toBe(-7776000);
    expect(recencyScore('1y')).toBe(-31536000);
  });

  it('returns 0 for unknown formats', () => {
    expect(recencyScore('')).toBe(0);
    expect(recencyScore('yesterday')).toBe(0);
  });

  it('orders newest first', () => {
    expect(recencyScore('5m')).toBeGreaterThan(recencyScore('2h'));
    expect(recencyScore('2d')).toBeGreaterThan(recencyScore('3w'));
    expect(recencyScore('2w')).toBeGreaterThan(recencyScore('2mo'));
    expect(recencyScore('6mo')).toBeGreaterThan(recencyScore('2y'));
  });
});
