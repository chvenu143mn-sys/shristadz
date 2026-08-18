import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Chip } from './Chip';

describe('Chip Component', () => {
  it('selected state uses neutral ink fill', () => {
    render(<Chip selected>Fashion</Chip>);
    const chip = screen.getByRole('button');
    expect(chip).toHaveClass('bg-ink', 'text-bg');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
  });

  it('unselected uses neutral surface', () => {
    render(<Chip>Home</Chip>);
    const chip = screen.getByRole('button');
    expect(chip).toHaveClass('bg-surface');
    expect(chip).toHaveAttribute('aria-pressed', 'false');
  });
});