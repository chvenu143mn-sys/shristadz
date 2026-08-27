import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { ToastProvider, useToast } from './Toast';

function Trigger() {
  const { toast } = useToast();
  return <button onClick={() => toast('Saved!')}>Fire</button>;
}

const LEGACY_TAILWIND_WRAP =
  'pointer-events-none fixed inset-x-0 bottom-0 z-toast flex flex-col items-center';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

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
  });

  it('uses the canonical ui-toast-wrap container (single implementation)', () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    const wrap = document.querySelector('.ui-toast-wrap');
    expect(wrap).not.toBeNull();
    expect(wrap!.className).toBe('ui-toast-wrap');
    expect(wrap!.className).not.toContain('z-toast');
    expect(wrap!.className).not.toContain('pointer-events-none');
    expect(document.querySelector(`[class*="fixed inset-x-0 bottom-0"]`)).toBeNull();
  });

  it('renders zero toasts initially (identical empty initial state)', () => {
    const html = renderToString(
      <ToastProvider>
        <span>child</span>
      </ToastProvider>
    );
    expect(html).toContain('ui-toast-wrap');
    expect(html).not.toContain('ui-toast animate-slide-up');
    expect(html).not.toContain(LEGACY_TAILWIND_WRAP);
  });

  it('server HTML and client hydration produce identical DOM with zero warnings', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const serverHtml = renderToString(
      <ToastProvider>
        <span>child</span>
      </ToastProvider>
    );

    const host = document.createElement('div');
    host.innerHTML = serverHtml;
    document.body.appendChild(host);

    act(() => {
      hydrateRoot(host, <ToastProvider><span>child</span></ToastProvider>);
    });

    const hydrationErrors = errSpy.mock.calls.filter((args) =>
      args.some(
        (a) =>
          typeof a === 'string' &&
          (a.includes('hydrat') || a.includes('did not match') || a.includes('mismatch'))
      )
    );
    expect(hydrationErrors).toEqual([]);

    const wrap = host.querySelector('.ui-toast-wrap');
    expect(wrap).not.toBeNull();
    expect(wrap!.className).toBe('ui-toast-wrap');
    expect(host.innerHTML).not.toContain(LEGACY_TAILWIND_WRAP);

    host.remove();
  });

  it('supports multiple concurrent toasts', () => {
    vi.useFakeTimers();
    function Multi() {
      const { toast } = useToast();
      return (
        <>
          <button onClick={() => toast('One')}>A</button>
          <button onClick={() => toast('Two')}>B</button>
        </>
      );
    }
    render(
      <ToastProvider>
        <Multi />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'A' }).click());
    act(() => screen.getByRole('button', { name: 'B' }).click());
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(screen.getByText('Two')).toBeInTheDocument();
    expect(document.querySelectorAll('.ui-toast').length).toBe(2);
    act(() => vi.advanceTimersByTime(2500));
    expect(document.querySelectorAll('.ui-toast').length).toBe(0);
  });

  it('handles rapid consecutive toasts without leaking DOM', () => {
    vi.useFakeTimers();
    function Rapid() {
      const { toast } = useToast();
      return <button onClick={() => { toast('r1'); toast('r2'); toast('r3'); }}>R</button>;
    }
    render(
      <ToastProvider>
        <Rapid />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'R' }).click());
    expect(document.querySelectorAll('.ui-toast').length).toBe(3);
    act(() => vi.advanceTimersByTime(2500));
    expect(document.querySelectorAll('.ui-toast').length).toBe(0);
    expect(document.querySelector('.ui-toast-wrap')).not.toBeNull();
  });
});
