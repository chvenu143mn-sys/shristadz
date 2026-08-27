import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { FollowButton } from './FollowButton';
import { ListRow } from './ListRow';
import { SettingsRow } from './SettingsRow';

describe('FollowButton Component', () => {
  it('following=true uses neutral outline', () => {
    render(<FollowButton following onToggle={() => {}} />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveClass('ui-follow--on');
    expect(btn).toHaveTextContent('Following');
    expect(btn).toHaveAttribute('aria-pressed', 'true');
  });

  it('following=false uses accent fill as primary CTA', () => {
    render(<FollowButton following={false} onToggle={() => {}} />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveClass('ui-follow--off');
    expect(btn).toHaveTextContent('Follow');
    expect(btn).toHaveAttribute('aria-pressed', 'false');
  });

  it('fires onToggle on click', () => {
    let clicked = false;
    render(<FollowButton following={false} onToggle={() => (clicked = true)} />);
    fireEvent.click(screen.getByRole('button'));
    expect(clicked).toBe(true);
  });
});

describe('ListRow Component', () => {
  it('renders label and value', () => {
    render(<ListRow label="Notifications" value="On" />);
    expect(screen.getByText('Notifications')).toBeInTheDocument();
    expect(screen.getByText('On')).toBeInTheDocument();
  });
});

describe('SettingsRow Component', () => {
  it('renders value column and label', () => {
    render(<SettingsRow label="Language" value="English" />);
    expect(screen.getByText('Language')).toBeInTheDocument();
    expect(screen.getByText('English')).toBeInTheDocument();
  });
});