import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Button } from './Button';

describe('Button Component', () => {
  it('renders primary variant with orange background', () => {
    render(<Button variant="primary">Click</Button>);
    expect(screen.getByRole('button')).toHaveClass('ui-btn--primary');
    expect(screen.getByRole('button')).toHaveTextContent('Click');
  });

  it('applies base ui-btn class with rmd radius', () => {
    render(<Button variant="primary">Click</Button>);
    expect(screen.getByRole('button')).toHaveClass('ui-btn');
  });

  it('shows loading spinner when loading=true', () => {
    render(<Button variant="primary" loading>Loading...</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('data-loading', '');
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('destructive variant uses error red', () => {
    render(<Button variant="destructive">Delete</Button>);
    expect(screen.getByRole('button')).toHaveClass('ui-btn--destructive');
  });
});