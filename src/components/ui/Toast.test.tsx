import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ToastProvider, useToast } from './Toast';

function Trigger() {
  const { toast } = useToast();
  return <button onClick={() => toast('Saved!')}>Fire</button>;
}

describe('Toast Component', () => {
  it('shows message after toast() call then auto-dismisses', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    const btn = screen.getByRole('button', { name: 'Fire' });
    act(() => btn.click());
    expect(screen.getByText('Saved!')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2500));
    expect(screen.queryByText('Saved!')).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('uses z-toast token', () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    screen.getByRole('button', { name: 'Fire' }).click();
    const container = document.querySelector('[class*="z-toast"]');
    expect(container).not.toBeNull();
    expect(container!.className).not.toContain('z-[60]');
  });
});