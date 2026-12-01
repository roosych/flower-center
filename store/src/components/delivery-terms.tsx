import { WalletIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { DeliveryZone, PaymentMethod } from "@/lib/types";
import { Money } from "./price";

/**
 * Under "Delivery and payment" when the page asks for it: the zones with their prices and the payment methods, as
 * they are set up today — the text never has to repeat prices that change.
 */
export async function DeliveryTerms({ zones, payments }: { zones: DeliveryZone[]; payments: PaymentMethod[] }) {
  const t = await getTranslations("info");
  const free = zones.some((z) => z.free_from !== null && z.price > 0);
  const min = zones.some((z) => z.min_order !== null);

  return (
    <div className="flex max-w-[68ch] flex-col gap-6">
      {zones.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-bold">{t("zones")}</h2>
          <div className="overflow-x-auto rounded-2xl bg-page">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="px-4 py-3 font-normal">{t("zone")}</th>
                  <th className="px-4 py-3 text-right font-normal">{t("price")}</th>
                  {free && <th className="px-4 py-3 text-right font-normal">{t("freeFrom")}</th>}
                  {min && <th className="px-4 py-3 text-right font-normal">{t("minOrder")}</th>}
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr key={zone.id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2 font-bold">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: zone.color }} />
                        {zone.name}
                      </span>
                      {zone.description && <span className="mt-0.5 block text-xs text-muted">{zone.description}</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                      {zone.price === 0 ? <span className="text-accent">{t("free")}</span> : <Money value={zone.price} />}
                    </td>
                    {free && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">{zone.free_from !== null && zone.price > 0 ? <Money value={zone.free_from} /> : "—"}</td>
                    )}
                    {min && <td className="px-4 py-3 text-right whitespace-nowrap">{zone.min_order !== null ? <Money value={zone.min_order} /> : "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {payments.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-bold">{t("payments")}</h2>
          <ul className="flex flex-col gap-2.5 rounded-2xl bg-page p-4 text-sm">
            {payments.map((method) => (
              <li key={method.id} className="flex items-start gap-2.5">
                <WalletIcon className="mt-0.5 size-4 shrink-0 text-olive" />
                <span>
                  <b className="font-bold">{method.name}</b>
                  {method.description && <span className="text-muted"> — {method.description}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
