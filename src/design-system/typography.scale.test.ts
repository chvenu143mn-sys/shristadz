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

describe('Font Invariant  -  Bricolage Grotesque + Instrument Sans (regression-locked)', () => {
  it('sans[0] is var(--font-body)', () => {
    expect(typography.fontFamily.sans[0]).toBe('var(--font-body)');
  });
  it('display[0] is var(--font-display)', () => {
    expect(typography.fontFamily.display[0]).toBe('var(--font-display)');
  });
  it('sans includes system fallback after the body face', () => {
    expect(typography.fontFamily.sans).toContain('ui-sans-serif');
    expect(typography.fontFamily.sans).toContain('system-ui');
  });
  it('typography.ts carries FONT INVARIANT comment', () => {
    const src = readFileSync(join(process.cwd(), 'src/design-system/typography.ts'), 'utf8');
    expect(src).toContain('FONT INVARIANT');
    expect(src).toContain('Bricolage Grotesque');
    expect(src).toContain('var(--font-body)');
    expect(src).toContain('var(--font-display)');
  });
  it('globals.css uses var(--font-body)', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toContain('var(--font-body)');
  });
  it('feednext.css --fn-font uses var(--font-body)', () => {
    const css = readFileSync(join(process.cwd(), 'src/features/feednext/feednext.css'), 'utf8');
    expect(css).toContain('--fn-font: var(--font-body)');
  });
  it('layout.tsx wires next/font/google display + body variables', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/layout.tsx'), 'utf8');
    expect(src).toContain('next/font/google');
    expect(src).toContain('Bricolage_Grotesque');
    expect(src).toContain('Instrument_Sans');
    expect(src).toContain('--font-display');
    expect(src).toContain('--font-body');
    expect(src).toContain('displayFont.variable');
    expect(src).toContain('bodyFont.variable');
  });
});
