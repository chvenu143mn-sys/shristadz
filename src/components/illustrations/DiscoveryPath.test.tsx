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

  it('renders static dot at progress point when progress set', () => {
    const { container } = render(<DiscoveryPath size={120} animate={false} progress={0.5} />);
    const dot = container.querySelector("circle[data-progress-dot]");
    expect(dot).toBeInTheDocument();
    expect(dot!.getAttribute("cx")).not.toBe("20");
  });

  it('hides animated dot when progress set', () => {
    const { container } = render(<DiscoveryPath size={120} animate progress={0.25} />);
    expect(container.querySelector('animateMotion')).not.toBeInTheDocument();
  });

  it('upload variant uses different path', () => {
    const { container } = render(<DiscoveryPath size={120} variant="upload" animate={false} />);
    expect(container.querySelector("path[data-path]")!.getAttribute("d")).not.toContain("100 22");
  });
});