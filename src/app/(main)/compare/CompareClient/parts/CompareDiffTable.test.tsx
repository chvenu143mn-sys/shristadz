import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CompareDiffTable } from './CompareDiffTable';

describe('CompareDiffTable cheapest', () => {
  it('ignores non-numeric prices when picking cheapest', () => {
    render(
      <CompareDiffTable
        products={[{}, {}]}
        prices={['abc', '100']}
        variants={[null, null]}
        quantities={[null, null]}
        uniqueVariant={false}
      />
    );
    const cells = screen.getAllByText(/Lowest price|—/);
    expect(cells[1]).toHaveTextContent('Lowest price');
  });

  it('treats empty prices as Infinity', () => {
    render(
      <CompareDiffTable
        products={[{}, {}]}
        prices={[null, '250']}
        variants={[null, null]}
        quantities={[null, null]}
        uniqueVariant={false}
      />
    );
    const cells = screen.getAllByText(/Lowest price|—/);
    expect(cells[1]).toHaveTextContent('Lowest price');
  });
});
