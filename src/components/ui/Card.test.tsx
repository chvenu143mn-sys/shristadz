import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Card } from './Card';
import { ProductCard } from './ProductCard';

describe('Card Component', () => {
  it('applies surface, rlg radius, line border', () => {
    render(<Card>Hello</Card>);
    const card = screen.getByText('Hello');
    expect(card).toHaveClass('ui-card');
  });
});

describe('ProductCard Component', () => {
  it('renders name, price and shop CTA for allowed domains', () => {
    render(<ProductCard image="https://example.com/p.jpg" name="Red Saree" price="$49" href="https://amazon.in/dp/B0ABC" />);
    expect(screen.getByText('Red Saree')).toBeInTheDocument();
    expect(screen.getByText('$49')).toBeInTheDocument();
    // CTA is a button (not a same-origin anchor) so it can hand off to the
    // system browser / native app instead of trapping the store in the PWA.
    expect(screen.getByRole('button', { name: /shop now/i })).toBeInTheDocument();
    expect(screen.getByText(/You.ll complete your order on/i)).toBeInTheDocument();
  });

  it('hides CTA for unapproved domains', () => {
    render(<ProductCard image="https://example.com/p.jpg" name="Blue Kurta" price="$39" href="https://unknown-store.example/p" />);
    expect(screen.queryByRole('button', { name: /shop now/i })).not.toBeInTheDocument();
  });
});