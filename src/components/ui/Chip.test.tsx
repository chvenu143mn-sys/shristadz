import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Chip } from './Chip';

describe('Chip Component', () => {
  it('selected state uses accent soft', () => {
    render(<Chip selected>Fashion</Chip>);
    const chip = screen.getByRole('button');
    expect(chip).toHaveClass('bg-accent-soft');
    expect(chip).toHaveClass('text-accent');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
  });

  it('unselected uses neutral surface', () => {
    render(<Chip>Home</Chip>);
    const chip = screen.getByRole('button');
    expect(chip).toHaveClass('bg-surface');
    expect(chip).toHaveAttribute('aria-pressed', 'false');
  });
});