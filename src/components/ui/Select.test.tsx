import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Select } from './Select';
import { Switch } from './Switch';
import { Checkbox } from './Checkbox';

describe('Select Component', () => {
  it('renders native select with options', () => {
    render(
      <Select label="Country" name="country">
        <option value="in">India</option>
        <option value="us">USA</option>
      </Select>
    );
    const select = screen.getByLabelText('Country');
    expect(select).toHaveClass('focus:ring-accent-soft');
    expect(screen.getByRole('option', { name: 'India' })).toBeInTheDocument();
  });
});

describe('Switch Component', () => {
  it('uses accent when on', () => {
    render(<Switch checked onCheckedChange={() => {}} label="Dark mode" />);
    const sw = screen.getByRole('switch');
    expect(sw).toHaveClass('bg-accent');
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('toggles on click', () => {
    let value = false;
    render(<Switch checked={value} onCheckedChange={v => (value = v)} label="Dark mode" />);
    fireEvent.click(screen.getByRole('switch'));
    expect(value).toBe(true);
  });
});

describe('Checkbox Component', () => {
  it('shows accent fill when checked', () => {
    render(<Checkbox checked onCheckedChange={() => {}} label="I agree" />);
    const cb = screen.getByRole('checkbox');
    expect(cb).toHaveAttribute('aria-checked', 'true');
    expect(cb.querySelector('[class*="border-accent"]')).toBeInTheDocument();
  });
});