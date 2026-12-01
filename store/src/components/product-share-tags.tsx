import type { Product } from "@/lib/types";

/**
 * What a shared product link says about the product (Facebook / Instagram catalogs, Pinterest, messengers that read
 * it): it is a product, its price today in manats, that it can be ordered, new, its SKU and the shop as the brand.
 * Next's metadata knows no `og:type=product` nor `product:*` (and writes `name=`, not `property=`, for its own extra
 * tags), so they are written here; React puts <meta> into <head> wherever it is rendered.
 */
export function ProductShareTags({ product, brand }: { product: Product; brand: string }) {
  const price = (product.price / 100).toFixed(2);

  return (
    <>
      <meta property="og:type" content="product" />
      <meta property="product:price:amount" content={price} />
      <meta property="product:price:currency" content="AZN" />
      {product.old_price !== null && <meta property="product:original_price:amount" content={(product.old_price / 100).toFixed(2)} />}
      {product.old_price !== null && <meta property="product:original_price:currency" content="AZN" />}
      <meta property="product:availability" content="in stock" />
      <meta property="product:condition" content="new" />
      <meta property="product:brand" content={brand} />
      {product.sku && <meta property="product:retailer_item_id" content={product.sku} />}
    </>
  );
}
