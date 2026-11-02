import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

describe('Font Invariant  -  Geist Sans premium (regression-locked)', () => {
  it('sans[0] is var(--font-geist-sans)', () => {
    expect(typography.fontFamily.sans[0]).toBe('var(--font-geist-sans)');
  });
  it('sans includes system fallback after Geist', () => {
    expect(typography.fontFamily.sans).toContain('ui-sans-serif');
    expect(typography.fontFamily.sans).toContain('system-ui');
  });
  it('typography.ts carries FONT INVARIANT comment', () => {
    const src = readFileSync(join(process.cwd(), 'src/design-system/typography.ts'), 'utf8');
    expect(src).toContain('FONT INVARIANT');
    expect(src).toContain('Geist Sans premium');
    expect(src).toContain('var(--font-geist-sans)');
  });
  it('globals.css uses var(--font-geist-sans)', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toContain('var(--font-geist-sans)');
  });
  it('feednext.css --fn-font uses var(--font-geist-sans)', () => {
    const css = readFileSync(join(process.cwd(), 'src/features/feednext/feednext.css'), 'utf8');
    expect(css).toContain('--fn-font: var(--font-geist-sans)');
  });
  it('layout.tsx wires next/font/google Geist variable', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/layout.tsx'), 'utf8');
    expect(src).toContain('next/font/google');
    expect(src).toContain('Geist');
    expect(src).toContain('--font-geist-sans');
    expect(src).toContain('geistSans.variable');
  });
});