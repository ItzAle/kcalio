export const PRODUCT_SOURCES = ["mercadona_direct", "tracce", "superfudis", "open_prices"] as const;
export type ProductSource = (typeof PRODUCT_SOURCES)[number];

export type NormalizedProduct = {
  supermarket: string;
  productName: string;
  price: number;
  pricePerUnit: number | null;
  unit: string | null;
  imageUrl: string | null;
  productUrl: string | null;
  source: ProductSource;
};

export function isProductSource(value: string): value is ProductSource {
  return PRODUCT_SOURCES.some((source) => source === value);
}
