import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { ProductHead } from './ProductHead';

type Product = Parameters<typeof ProductHead>[0]['product'];

const baseProduct: Product = {
  id: 'p1',
  videoId: 'v1',
  storeName: 'Test Store',
  title: 'Test product',
  price: '100',
  mrp: '200',
  discountPercent: '50',
  imageUrl: null,
  realImageUrl: null,
  url: 'https://amazon.in/dp/B0ABC',
  urlCheckedAt: null,
  store: null,
  couponCode: null,
  couponLabel: null,
  isAffiliate: false,
  goodFor: null,
  skipIf: null,
  description: null,
} as Product;

const fetchMock = vi.fn(async () => ({
  ok: true,
  json: async () => ({ clickCount: 0 }),
}));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ProductHead discount', () => {
  it('shows discount for finite numbers', () => {
    render(<ProductHead product={baseProduct} nonAffiliateDisclosure={null} linkUnavailable={false} />);
    expect(screen.getByText('50% OFF')).toBeTruthy();
  });

  it('hides discount for non-numeric values instead of NaN% OFF', () => {
    render(
      <ProductHead
        product={{ ...baseProduct, discountPercent: 'abc' }}
        nonAffiliateDisclosure={null}
        linkUnavailable={false}
      />
    );
    expect(screen.queryByText(/% OFF/)).toBeNull();
  });

  it('keeps long product copy collapsed until the shopper expands it', () => {
    const longTitle = 'A very long product title that should not keep pushing the mobile PDP header taller and taller when merchants add more descriptive words';
    const longDescription = 'This is a longer creator supplied product description with enough detail to require progressive disclosure instead of permanently increasing the height of the product detail page on mobile.';

    render(
      <ProductHead
        product={{ ...baseProduct, title: longTitle, description: longDescription }}
        nonAffiliateDisclosure={null}
        linkUnavailable={false}
      />
    );

    const heading = screen.getByRole('heading', { name: longTitle });
    expect(heading).toHaveClass('pd-title--clamped');

    const titleToggle = screen.getByRole('button', { name: /show full product title/i });
    expect(titleToggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(titleToggle);

    expect(heading).toHaveClass('pd-title--expanded');
    expect(screen.getByRole('button', { name: /collapse product title/i })).toHaveAttribute('aria-expanded', 'true');

    const description = screen.getByText(longDescription);
    expect(description).toHaveClass('pd-desc--clamped');

    fireEvent.click(screen.getByRole('button', { name: /show full product description/i }));

    expect(description).toHaveClass('pd-desc--expanded');
  });
});
