import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Tabs } from './Tabs';

const tabs = [
  { value: 'following', label: 'Following' },
  { value: 'for-you', label: 'For You' },
];

describe('Tabs Component', () => {
  it('marks active tab selected', () => {
    render(<Tabs tabs={tabs} value="for-you" onChange={() => {}} />);
    expect(screen.getByRole('tab', { name: 'For You' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Following' })).toHaveAttribute('aria-selected', 'false');
  });

  it('fires onChange on click', () => {
    let value = 'following';
    render(<Tabs tabs={tabs} value={value} onChange={v => (value = v)} />);
    fireEvent.click(screen.getByRole('tab', { name: 'For You' }));
    expect(value).toBe('for-you');
  });

  it('pill variant uses neutral surface for active', () => {
    render(<Tabs tabs={tabs} value="for-you" onChange={() => {}} variant="pill" />);
    expect(screen.getByRole('tab', { name: 'For You' })).toHaveClass('bg-surface-2', 'text-ink');
  });
});