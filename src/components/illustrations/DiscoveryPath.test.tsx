import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { DiscoveryPath } from './DiscoveryPath';

describe('DiscoveryPath Component', () => {
  it('renders svg with role img', () => {
    render(<DiscoveryPath />);
    expect(screen.getByRole('img', { name: /discovery/i })).toBeInTheDocument();
  });

  it('honors size prop', () => {
    render(<DiscoveryPath size={200} />);
    const svg = screen.getByRole('img', { name: /discovery/i });
    expect(svg).toHaveAttribute('width', '200');
    expect(svg).toHaveAttribute('height', '200');
  });

  it('includes animated travel dot when animate=true', () => {
    const { container } = render(<DiscoveryPath animate />);
    expect(container.querySelector('animateMotion')).not.toBeNull();
  });

  it('omits travel dot when animate=false', () => {
    const { container } = render(<DiscoveryPath animate={false} />);
    expect(container.querySelector('animateMotion')).toBeNull();
  });
});