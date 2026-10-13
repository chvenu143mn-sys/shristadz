import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Badge, VerifiedBadge } from './Badge';

describe('Badge Component', () => {
  it('renders children', () => {
    render(<Badge>New</Badge>);
    expect(screen.getByText('New')).toBeInTheDocument();
  });
});

describe('VerifiedBadge Component', () => {
  it('uses neutral verified token color (not blue/green)', () => {
    render(<VerifiedBadge />);
    const svg = screen.getByLabelText('Verified');
    expect(svg).toHaveAttribute('class', expect.stringContaining('text-verified'));
    expect(svg.innerHTML).not.toContain('#1DA1F2');
  });
});