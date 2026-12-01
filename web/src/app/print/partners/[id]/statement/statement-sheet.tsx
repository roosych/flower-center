"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ApiError, api } from "@/lib/api/client";
import type { Statement } from "@/lib/api/types";
import { date } from "@/lib/format";
import { PrintToolbar, Sheet, Signatures, amount, usePrintOnLoad } from "../../../print-bits";

/**
 * The reconciliation statement as an A4 sheet: both parties, the movement with the balance after each line, the
 * balances at the start and the end, the sentence both sign. `?from=&to=&locale=` as the API takes them.
 */
export function StatementSheet({ id }: { id: number }) {
    const t = useTranslations("invoice");
    const params = useSearchParams();
    const query = new URLSearchParams();
    for (const key of ["from", "to", "locale"]) {
        const value = params.get(key);
        if (value) query.set(key, value);
    }
    const { data, error } = useQuery({
        queryKey: ["partners", id, "statement-print", query.toString()],
        queryFn: async () => (await api<{ data: Statement }>(`/partners/${id}/statement?${query.toString()}`)).data,
    });
    usePrintOnLoad(!!data);

    if (error) return <p className="p-8 text-sm text-destructive">{error instanceof ApiError ? error.message : t("failed")}</p>;
    if (!data) return <p className="p-8 text-sm text-muted-foreground">{t("loading")}</p>;
    const l = data.labels;
    const balance = (value: number) => (value < 0 ? `−${amount(-value)}` : amount(value));
    const th = "border border-black px-2 py-1";
    const td = "border border-black px-2 py-1";

    return (
        <div className="min-h-screen bg-muted/40 print:bg-white">
            <PrintToolbar title={`${data.title} · ${data.buyer.name}`} locale={data.locale} />
            <Sheet>
                <header className="border-b border-black pb-3 text-center">
                    <h1 className="text-lg font-bold">{data.title}</h1>
                    <p>{data.period}</p>
                </header>

                <section className="grid grid-cols-2 gap-6 py-4">
                    {[
                        [l.seller, data.seller],
                        [l.buyer, data.buyer],
                    ].map(([title, party]) => {
                        const p = party as Statement["seller"];
                        return (
                            <div key={title as string} className="flex flex-col gap-0.5">
                                <span className="text-[10px] font-semibold tracking-wide text-neutral-600 uppercase">{title as string}</span>
                                <b className="text-[13px]">{p.name}</b>
                                {p.voen && (
                                    <span>
                                        {l.voen}: {p.voen}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </section>

                <table className="w-full border-collapse tabular-nums">
                    <thead className="bg-neutral-100">
                        <tr>
                            <th className={`${th} w-24 text-left`}>{l.date}</th>
                            <th className={`${th} text-left`}>{l.document}</th>
                            <th className={`${th} w-28 text-right`}>{l.debit}</th>
                            <th className={`${th} w-28 text-right`}>{l.credit}</th>
                            <th className={`${th} w-28 text-right`}>{l.balance}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr className="font-semibold">
                            <td className={td}>{date(data.from)}</td>
                            <td className={td}>{l.opening}</td>
                            <td className={td} />
                            <td className={td} />
                            <td className={`${td} text-right`}>{balance(data.opening)}</td>
                        </tr>
                        {data.rows.map((row, i) => (
                            <tr key={i} className="break-inside-avoid">
                                <td className={td}>{date(row.date)}</td>
                                <td className={td}>{row.text}</td>
                                <td className={`${td} text-right`}>{row.debit ? amount(row.debit) : ""}</td>
                                <td className={`${td} text-right`}>{row.credit ? amount(row.credit) : ""}</td>
                                <td className={`${td} text-right`}>{balance(row.balance)}</td>
                            </tr>
                        ))}
                        {data.rows.length === 0 && (
                            <tr>
                                <td colSpan={5} className={`${td} text-center text-neutral-600`}>
                                    {l.empty}
                                </td>
                            </tr>
                        )}
                        <tr className="font-semibold">
                            <td className={td} />
                            <td className={td}>{l.turnover}</td>
                            <td className={`${td} text-right`}>{amount(data.debit)}</td>
                            <td className={`${td} text-right`}>{amount(data.credit)}</td>
                            <td className={td} />
                        </tr>
                        <tr className="font-bold">
                            <td className={td}>{date(data.to)}</td>
                            <td className={td}>{l.closing}</td>
                            <td className={td} />
                            <td className={td} />
                            <td className={`${td} text-right`}>{balance(data.closing)}</td>
                        </tr>
                    </tbody>
                </table>

                <p className="mt-4 font-semibold">{data.result}</p>

                <Signatures left={l.from_seller} right={l.from_buyer} caption={l.signature} stamp={l.stamp} />
            </Sheet>
        </div>
    );
}
