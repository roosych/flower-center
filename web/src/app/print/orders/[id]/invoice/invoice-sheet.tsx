"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ApiError, api } from "@/lib/api/client";
import type { Invoice } from "@/lib/api/types";
import { date } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { PrintToolbar, Sheet, Signatures, amount, usePrintOnLoad } from "../../../print-bits";

/**
 * The delivery note of an order as an A4 sheet. The language is the note's own (`?locale=`, by default the
 * partner's), not the panel's: the words come from the API. `?print=1` opens the print dialog once it is drawn.
 */
export function InvoiceSheet({ id }: { id: number }) {
    const t = useTranslations("invoice");
    const params = useSearchParams();
    const locale = params.get("locale");
    const { data, error } = useQuery({
        queryKey: ["orders", id, "invoice", locale],
        queryFn: async () => (await api<{ data: Invoice }>(`/orders/${id}/invoice${locale ? `?locale=${locale}` : ""}`)).data,
    });
    usePrintOnLoad(!!data);

    if (error) return <p className="p-8 text-sm text-destructive">{error instanceof ApiError ? error.message : t("failed")}</p>;
    if (!data) return <p className="p-8 text-sm text-muted-foreground">{t("loading")}</p>;
    const l = data.labels;

    return (
        <div className="min-h-screen bg-muted/40 print:bg-white">
            <PrintToolbar title={data.title} locale={data.locale} />

            <Sheet>
                <header className="flex items-start justify-between gap-6 border-b border-black pb-3">
                    <h1 className="text-xl font-bold">{data.title}</h1>
                    <span className="text-right">
                        {l.date}: <b>{date(data.date)}</b>
                    </span>
                </header>

                <section className="grid grid-cols-2 gap-6 py-4">
                    <Party
                        title={l.seller}
                        rows={[
                            [null, data.seller.name],
                            [l.voen, data.seller.voen],
                            [l.address, data.seller.address],
                            [l.phone, formatPhone(data.seller.phone)],
                            [l.bank, data.seller.bank],
                        ]}
                    />
                    <Party
                        title={l.buyer}
                        rows={[
                            [null, data.buyer.name],
                            [l.voen, data.buyer.voen],
                            [l.address, data.buyer.address],
                            [l.phone, formatPhone(data.buyer.phone)],
                            [l.contact, data.buyer.person],
                        ]}
                    />
                </section>
                {data.recipient && (
                    <p className="pb-3">
                        {l.recipient}: {data.recipient.name}
                        {data.recipient.phone && `, ${formatPhone(data.recipient.phone)}`}
                    </p>
                )}

                <table className="w-full border-collapse [&_td]:border [&_td]:border-black [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-black [&_th]:px-2 [&_th]:py-1">
                    <thead className="bg-neutral-100 print:bg-neutral-100">
                        <tr>
                            <th className="w-8">{l.n}</th>
                            <th className="text-left">{l.name}</th>
                            <th className="w-24 text-left">{l.sku}</th>
                            <th className="w-16 text-right">{l.quantity}</th>
                            <th className="w-12">{l.unit_header}</th>
                            <th className="w-24 text-right">{l.price}</th>
                            <th className="w-28 text-right">{l.sum}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.lines.map((line) => (
                            <tr key={line.n} className="break-inside-avoid">
                                <td className="text-center tabular-nums">{line.n}</td>
                                <td>
                                    {line.name}
                                    {line.details && <span className="block text-[11px] text-neutral-600">{line.details}</span>}
                                </td>
                                <td className="tabular-nums">{line.sku ?? ""}</td>
                                <td className="text-right tabular-nums">{line.quantity}</td>
                                <td className="text-center">{l.unit}</td>
                                <td className="text-right tabular-nums">{amount(line.unit_price)}</td>
                                <td className="text-right tabular-nums">{amount(line.total)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <dl className="ml-auto mt-3 grid w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 tabular-nums">
                    <Total label={l.items_total} value={data.items_total} />
                    {data.discount > 0 && <Total label={l.discount} value={-data.discount} />}
                    {data.delivery > 0 && <Total label={l.delivery} value={data.delivery} />}
                    <Total label={l.total} value={data.total} strong />
                    {data.paid > 0 && <Total label={l.paid} value={data.paid} />}
                    {data.paid > 0 && <Total label={l.due} value={data.due} strong />}
                </dl>
                <p className="mt-2 text-right">
                    {data.payment_method && `${l.payment_method}: ${data.payment_method}`}
                    {data.due_on && data.due > 0 && ` · ${l.due_on}: ${date(data.due_on)}`}
                </p>

                <Signatures left={l.released} right={l.received} caption={l.signature} />
            </Sheet>
        </div>
    );
}

function Party({ title, rows }: { title: string; rows: [string | null, string | null][] }) {
    return (
        <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600">{title}</span>
            {rows
                .filter(([, value]) => value && value !== "—")
                .map(([label, value], i) =>
                    label ? (
                        <span key={i} className="whitespace-pre-line">
                            {label}: {value}
                        </span>
                    ) : (
                        <b key={i} className="text-[13px]">
                            {value}
                        </b>
                    ),
                )}
        </div>
    );
}

function Total({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
    return (
        <>
            <dt className={strong ? "font-bold" : undefined}>{label}</dt>
            <dd className={strong ? "text-right font-bold" : "text-right"}>{amount(value)} ₼</dd>
        </>
    );
}
