import { describe, it, expect } from 'vitest';
import { zIndex } from './z';

describe('Z-Index Tokens', () => {
  it('sheet > nav hierarchy', () => {
    expect(zIndex.sheet).toBe(50);
    expect(zIndex.nav).toBe(40);
    expect(zIndex.sheet > zIndex.nav).toBe(true);
  });

  it('toast sits above sheet', () => {
    expect(zIndex.toast).toBe(60);
    expect(zIndex.toast > zIndex.sheet).toBe(true);
  });
});

import { spacing } from './spacing';

describe('Spacing Scale', () => {
  it('extends to 64px', () => {
    expect(spacing).toContain(64);
    expect(spacing.length).toBe(11);
  });
});