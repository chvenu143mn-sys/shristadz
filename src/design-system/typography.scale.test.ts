import { describe, it, expect } from 'vitest';
import { typography } from './typography';

describe('Typography Scale', () => {
  it('displayLg exists with 28px size', () => {
    expect(typography.fontSize.displayLg).toBeDefined();
    expect(typography.fontSize.displayLg[0]).toBe('28px');
  });

  it('displayLg has correct leading/weight', () => {
    expect(typography.fontSize.displayLg[1].lineHeight).toBe('1.15');
    expect(typography.fontSize.displayLg[1].fontWeight).toBe('700');
  });
});