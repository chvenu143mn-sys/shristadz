import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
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
});
