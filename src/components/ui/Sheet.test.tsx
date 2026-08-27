import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { Sheet } from './Sheet';
import { BottomSheet } from './BottomSheet';

afterEach(cleanup);

describe('Sheet Component', () => {
  it('renders children when open', () => {
    render(
      <Sheet open onOpenChange={() => {}}>
        <p>Sheet content</p>
      </Sheet>
    );
    expect(screen.getByText('Sheet content')).toBeInTheDocument();
  });

  it('closes on backdrop click', () => {
    let open = true;
    render(
      <Sheet open={open} onOpenChange={v => (open = v)}>
        <p>Content</p>
      </Sheet>
    );
    const backdrop = document.querySelector('.ui-sheet-overlay');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);
    expect(open).toBe(false);
  });

  it('uses z-sheet token not literal z-50', () => {
    render(
      <Sheet open onOpenChange={() => {}}>
        <p>Content</p>
      </Sheet>
    );
    document.querySelectorAll('[class*="fixed"]').forEach(el => {
      expect(el.className).not.toContain('z-50');
    });
  });

  it('backdrop uses ui-sheet-overlay so it covers nav', () => {
    render(<Sheet open onOpenChange={() => {}}><div>Body</div></Sheet>);
    const backdrop = document.querySelector('.ui-sheet-overlay');
    expect(backdrop?.className).toContain('ui-sheet-overlay');
  });

  it('handle uses ui-sheet-handle class', () => {
    render(<Sheet open onOpenChange={() => {}}><div>Body</div></Sheet>);
    const handle = document.querySelector('[data-handle]');
    expect(handle?.className).toContain('ui-sheet-handle');
  });

  it('drag on handle beyond threshold closes', () => {
    const onOpenChange = vi.fn();
    render(<Sheet open onOpenChange={onOpenChange}><div>Body</div></Sheet>);
    const handle = document.querySelector('[data-handle]')!;
    fireEvent.pointerDown(handle, { clientY: 0 });
    fireEvent.pointerMove(handle, { clientY: 140 });
    fireEvent.pointerUp(handle, { clientY: 140 });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('BottomSheet alias', () => {
  it('shares Sheet API', () => {
    render(
      <BottomSheet open onOpenChange={() => {}}>
        <p>Bottom content</p>
      </BottomSheet>
    );
    expect(screen.getByText('Bottom content')).toBeInTheDocument();
  });
});