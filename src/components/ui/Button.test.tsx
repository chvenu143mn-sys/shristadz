import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Button } from './Button';

describe('Button Component', () => {
  it('renders primary variant with orange background', () => {
    render(<Button variant="primary">Click</Button>);
    expect(screen.getByRole('button')).toHaveClass('bg-accent');
    expect(screen.getByRole('button')).toHaveTextContent('Click');
  });

  it('applies rmd radius to primary variant', () => {
    render(<Button variant="primary">Click</Button>);
    expect(screen.getByRole('button')).toHaveClass('rounded-rmd');
  });

  it('shows loading spinner when loading=true', () => {
    render(<Button variant="primary" loading>Loading...</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('data-loading', '');
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('destructive variant uses error red', () => {
    render(<Button variant="destructive">Delete</Button>);
    expect(screen.getByRole('button')).toHaveClass('bg-error');
  });
});