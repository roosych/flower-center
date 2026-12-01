import { getPaymentMethods, getSite } from "@/lib/api";
import type { ProductCard } from "@/lib/types";
import { ProductService } from "./product-service";
import { displayPhone } from "./site-header";

/**
 * ProductService with the shop's own data: payment methods and contacts (both cached by the API client); for flowers
 * (not an add-on) the shop's note that the bouquet is made by hand and may differ from its photo.
 */
export async function ProductServiceBlock({ locale, type }: { locale: string; type: ProductCard["type"] }) {
  const [site, payments] = await Promise.all([getSite(locale), getPaymentMethods(locale)]);
  const phone = site.shop.phone;

  return (
    <ProductService
      payments={payments.map((p) => p.name)}
      phone={phone}
      phoneLabel={phone ? displayPhone(phone) : null}
      whatsapp={site.shop.whatsapp ?? phone}
      photoNote={type === "addon" ? null : (site.photo_note ?? null)}
    />
  );
}
