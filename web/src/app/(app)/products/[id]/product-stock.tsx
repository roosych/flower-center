"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { FieldErrors } from "@/components/form-fields";
import { StockPicker, useStockOptions } from "@/components/stock-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StockComponent } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** What one piece takes from the stock, and how many pieces what is left is enough for. */
export function ComponentsEditor({ value, onChange, errors, showEnough }: { value: StockComponent[]; onChange: (value: StockComponent[]) => void; errors: FieldErrors; showEnough: boolean }) {
    const t = useTranslations("stock");
    const { data: options = [] } = useStockOptions();
    const byId = new Map(options.map((o) => [o.id, o]));
    const enough = value.length
        ? Math.max(0, Math.min(...value.map((c) => (byId.has(c.stock_item_id) && c.quantity > 0 ? Math.floor(byId.get(c.stock_item_id)!.available / c.quantity) : Infinity))))
        : null;

    return (
        <div className="flex flex-col gap-2">
            {value.map((component, index) => {
                const item = byId.get(component.stock_item_id);
                const message = errors[`components.${index}.stock_item_id`]?.[0] ?? errors[`components.${index}.quantity`]?.[0];
                return (
                    <div key={index} className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            <StockPicker
                                value={component.stock_item_id || null}
                                onChange={(id) => onChange(value.map((c, i) => (i === index ? { ...c, stock_item_id: id } : c)))}
                                options={options}
                                invalid={!!message}
                                className="min-w-0 flex-1"
                            />
                            <Input
                                value={component.quantity ? String(component.quantity) : ""}
                                onChange={(e) => onChange(value.map((c, i) => (i === index ? { ...c, quantity: Number(e.target.value.replace(/\D/g, "").slice(0, 5)) } : c)))}
                                inputMode="numeric"
                                className="w-20 text-right tabular-nums"
                                aria-label={t("quantity")}
                            />
                            <span className="type-meta w-10">{item ? t(`unitShort.${item.unit}`) : ""}</span>
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={t("removeLine")} onClick={() => onChange(value.filter((_, i) => i !== index))}>
                                <Trash2Icon />
                            </Button>
                        </div>
                        {message && <p className="text-sm text-destructive">{message}</p>}
                    </div>
                );
            })}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, { stock_item_id: 0, quantity: 1 }])}>
                    <PlusIcon /> {t("addComponent")}
                </Button>
                {showEnough && enough !== null && Number.isFinite(enough) && <span className={cn("text-sm font-medium", enough === 0 && "text-destructive")}>{t("enough", { count: enough })}</span>}
                {showEnough && value.length === 0 && <span className="type-meta">{t("notLinked")}</span>}
            </div>
            {options.length === 0 && (
                <p className="type-meta">
                    <Link href="/stock" className="underline underline-offset-2">
                        {t("noItemsYetText")}
                    </Link>
                </p>
            )}
        </div>
    );
}
