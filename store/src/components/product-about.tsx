import { useTranslations } from "next-intl";
import type { Product } from "@/lib/types";

/**
 * "About the product", the block under a product: the characteristics as a two-column table. The description is
 * in the top block (ProductDetails). No characteristics — no block.
 */
export function ProductAbout({ product }: { product: Product }) {
  const t = useTranslations("product");
  if (product.attributes.length === 0) return null;

  return (
    <section className="flex flex-col gap-6 rounded-[2rem] bg-surface p-6 sm:p-10">
      <h2 className="font-display text-2xl font-bold">{t("about")}</h2>
      <dl className="grid max-w-2xl grid-cols-[minmax(0,12rem)_1fr] content-start gap-x-6 gap-y-3 text-[15px]">
        {product.attributes.map((a) => (
          <div key={a.code} className="contents">
            <dt className="text-sm text-muted">{a.name}</dt>
            {/* Several values with commas: "Роза Кустовая роза" read as one name. */}
            <dd>{a.values.map((v) => v.name).join(", ")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
