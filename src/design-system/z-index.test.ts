import { describe, it, expect } from 'vitest';
import { zIndex } from './z';

describe('Z-Index Tokens', () => {
  it('preserves layer ordering (relative, not literal values)', () => {
    expect(zIndex.base).toBeLessThan(zIndex.overlay);
    expect(zIndex.overlay).toBeLessThan(zIndex.chrome);
    expect(zIndex.chrome).toBeLessThan(zIndex.header);
    expect(zIndex.header).toBeLessThan(zIndex.nav);
    expect(zIndex.nav).toBeLessThan(zIndex.sheet);
    expect(zIndex.sheet).toBeLessThan(zIndex.toast);
    expect(zIndex.toast).toBeLessThan(zIndex.critical);
  });
});

import { spacing } from './spacing';

describe('Spacing Scale', () => {
  it('extends to 64px', () => {
    expect(spacing).toContain(64);
    expect(spacing.length).toBe(11);
  });
});