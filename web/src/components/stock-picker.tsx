"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckIcon, ChevronsUpDownIcon, PackageIcon, SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api/client";
import type { StockOption, StockUnit } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export const STOCK_KEY = ["stock"] as const;

/** Every stock item not hidden (and the hidden ones still in use, by `ids`): for pickers. */
export function useStockOptions(enabled = true) {
    return useQuery({
        queryKey: [...STOCK_KEY, "options"],
        queryFn: async () => (await api<{ data: StockOption[] }>("/stock/options")).data,
        staleTime: 30_000,
        enabled,
    });
}

/** "25 ст.": a quantity with the item's short unit. */
export function useUnit() {
    const t = useTranslations("stock.unitShort");
    return (quantity: number, unit: StockUnit) => `${quantity.toLocaleString("ru-RU")} ${t(unit)}`;
}

/** Picks a stock item from a search; shows what is left of each. */
export function StockPicker({
    value,
    onChange,
    options,
    placeholder,
    invalid,
    disabled,
    className,
    clearLabel,
    onClear,
}: {
    value: number | null;
    onChange: (id: number) => void;
    /** Offers "none" at the top of the list (e.g. "Не списывать"). */
    clearLabel?: string;
    onClear?: () => void;
    options: StockOption[];
    placeholder?: string;
    invalid?: boolean;
    disabled?: boolean;
    className?: string;
}) {
    const t = useTranslations("stock");
    const unit = useUnit();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const current = options.find((o) => o.id === value);
    const needle = text.trim().toLocaleLowerCase();
    const found = options.filter((o) => (o.is_active || o.id === value) && (!needle || o.name.toLocaleLowerCase().includes(needle)));

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger render={<Button type="button" variant="outline" disabled={disabled} aria-invalid={invalid || undefined} className={cn("w-full justify-between font-normal", className)} />}>
                <span className={cn("truncate", !current && "text-muted-foreground")}>{current?.name ?? placeholder ?? t("pickItem")}</span>
                <ChevronsUpDownIcon className="text-muted-foreground" />
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="start">
                <div className="flex items-center gap-2 border-b px-3">
                    <SearchIcon className="size-4 text-muted-foreground" />
                    <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t("searchItem")} className="h-10 flex-1 bg-transparent text-sm outline-none" />
                </div>
                <div className="max-h-72 overflow-y-auto p-1">
                    {onClear && value !== null && (
                        <button
                            type="button"
                            onClick={() => {
                                onClear();
                                setOpen(false);
                                setText("");
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted"
                        >
                            <XIcon className="size-4 shrink-0" />
                            {clearLabel ?? t("none")}
                        </button>
                    )}
                    {found.length === 0 && <p className="type-meta p-4 text-center">{options.length === 0 ? t("noItemsYet") : t("nothingFound")}</p>}
                    {found.map((option) => (
                        <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                                onChange(option.id);
                                setOpen(false);
                                setText("");
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                        >
                            <PackageIcon className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">{option.name}</span>
                            <span className={cn("type-meta tabular-nums", option.available <= 0 && "text-destructive")}>{unit(option.available, option.unit)}</span>
                            <CheckIcon className={cn("size-4", option.id === value ? "opacity-100" : "opacity-0")} />
                        </button>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    );
}
