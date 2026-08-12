import { describe, it, expect } from 'vitest';
import { cn } from './cn';

describe('cn utility', () => {
  it('should return single class name', () => {
    expect(cn('hello')).toBe('hello');
  });

  it('should join multiple class names with spaces', () => {
    expect(cn('hello', 'world')).toBe('hello world');
  });

  it('should ignore falsy values', () => {
    expect(cn('hello', false, null, undefined, '', 0)).toBe('hello');
  });

  it('should merge conditional classes correctly', () => {
    const isDisabled = true;
    expect(cn('base-class', isDisabled && 'disabled')).toBe('base-class disabled');
  });
});
