import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { SearchBar } from './SearchBar';

describe('SearchBar Component', () => {
  it('shows clear button only when value exists', () => {
    const { rerender } = render(<SearchBar value="" onChange={() => {}} />);
    expect(screen.queryByRole('button', { name: /clear search/i })).not.toBeInTheDocument();
    rerender(<SearchBar value="hello" onChange={() => {}} />);
    expect(screen.getByRole('button', { name: /clear search/i })).toBeInTheDocument();
  });

  it('clears value on clear button click', () => {
    let value = 'hello';
    render(<SearchBar value={value} onChange={v => (value = v)} />);
    fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
    expect(value).toBe('');
  });
});