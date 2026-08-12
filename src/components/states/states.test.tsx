import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { SuccessState } from './SuccessState';
import { LoadingState } from './LoadingState';
import { DiscoveryPath } from '@/components/illustrations/DiscoveryPath';

describe('State Primitives', () => {
  it('EmptyState renders title and description', () => {
    render(<EmptyState title="No videos yet" description="Upload your first video" />);
    expect(screen.getByRole('heading', { name: /no videos yet/i })).toBeInTheDocument();
    expect(screen.getByText(/upload your first video/i)).toBeInTheDocument();
  });

  it('EmptyState renders illustration instead of icon when provided', () => {
    render(
      <EmptyState
        title="Empty"
        description="desc"
        illustration={<DiscoveryPath size={80} animate={false} />}
      />
    );
    expect(screen.getByRole('img', { name: /discovery/i })).toBeInTheDocument();
  });

  it('EmptyState triggers action', () => {
    const onAction = vi.fn();
    render(<EmptyState title="Empty" description="desc" actionLabel="Browse" onAction={onAction} />);
    screen.getByRole('button', { name: /browse/i }).click();
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('ErrorState renders retry action', () => {
    const onRetry = vi.fn();
    render(<ErrorState onRetry={onRetry} />);
    screen.getByRole('button', { name: /retry loading content/i }).click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('ErrorState renders illustration when provided', () => {
    render(
      <ErrorState illustration={<DiscoveryPath size={80} animate={false} />} />
    );
    expect(screen.getByRole('img', { name: /discovery/i })).toBeInTheDocument();
  });

  it('SuccessState renders success icon and title', () => {
    render(<SuccessState title="Upload complete" description="Your video is live" />);
    expect(screen.getByRole('heading', { name: /upload complete/i })).toBeInTheDocument();
  });

  it('LoadingState default variant renders animated DiscoveryPath', () => {
    const { container } = render(<LoadingState />);
    expect(screen.getByRole('status', { name: /loading/i })).toBeInTheDocument();
    expect(container.querySelector('animateMotion')).not.toBeNull();
  });

  it('LoadingState renders skeleton variants', () => {
    render(<LoadingState variant="feed" />);
    expect(screen.getByRole('status', { name: /loading feed/i })).toBeInTheDocument();
    render(<LoadingState variant="grid" />);
    expect(screen.getByRole('status', { name: /loading grid/i })).toBeInTheDocument();
    render(<LoadingState variant="list" />);
    expect(screen.getByRole('status', { name: /loading list/i })).toBeInTheDocument();
    render(<LoadingState variant="profile" />);
    expect(screen.getByRole('status', { name: /loading profile/i })).toBeInTheDocument();
  });
});
