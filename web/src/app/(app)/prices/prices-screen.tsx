"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheckIcon, ChevronDownIcon, HistoryIcon, ImageIcon, SearchIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ListFrame } from "@/components/data-list";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { PriceCheck, PriceList } from "@/lib/api/types";
import { date, dateTime } from "@/lib/format";
import { formatMoney, moneyInput, parseMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

const KEY = ["prices"] as const;

type Kind = "product" | "stem" | "packaging";
type Filter = "all" | "bouquet" | "constructor" | "addon" | "packaging";
const keyOf = (kind: Kind, id: number) => `${kind}:${id}`;

export function PricesScreen() {
    return (
        <RequirePermission permission="products.view">
            <Prices />
        </RequirePermission>
    );
}

/**
 * The daily price check: every price the shop sets on one page, changed in place. Saving marks today checked, so the
 * reminder on the home page goes quiet until tomorrow; "all right" marks it without changes.
 */
function Prices() {
    const t = useTranslations("prices");
    const tc = useTranslations("common");
    const locale = useLocale() as ContentLocale;
    const can = useCan();
    const editable = can("products.update");
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: KEY, queryFn: async () => (await api<{ data: PriceList }>("/prices")).data });
    // What was typed: key → the text in the field.
    const [typed, setTyped] = useState<Record<string, string>>({});
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [hidden, setHidden] = useState(false);

    const original = useMemo(() => {
        const prices = new Map<string, number>();
        data?.products.forEach((p) => {
            if (p.price !== null) prices.set(keyOf("product", p.id), p.price);
            p.stems?.forEach((s) => prices.set(keyOf("stem", s.id), s.price));
        });
        data?.packagings.forEach((k) => prices.set(keyOf("packaging", k.id), k.price));
        return prices;
    }, [data]);

    const changes = Object.entries(typed)
        .map(([key, text]) => ({ key, price: parseMoney(text) }))
        .filter(({ key, price }) => price !== null && price !== original.get(key));
    const invalid = Object.values(typed).some((text) => text.trim() !== "" && parseMoney(text) === null);

    const save = useMutation({
        mutationFn: async () =>
            (
                await api<{ data: PriceCheck }>("/prices/check", {
                    method: "POST",
                    body: JSON.stringify({
                        prices: changes.map(({ key, price }) => {
                            const [kind, id] = key.split(":");
                            return { kind, id: Number(id), price };
                        }),
                    }),
                })
            ).data,
        onSuccess: (check) => {
            toast.success(check.changed ? t("savedChanged", { count: check.changed }) : t("savedNone"));
            setTyped({});
            queryClient.invalidateQueries({ queryKey: KEY });
            queryClient.invalidateQueries({ queryKey: ["price-checks"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            queryClient.invalidateQueries({ queryKey: ["products"] });
            queryClient.invalidateQueries({ queryKey: ["packagings"] });
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });

    if (!data) return <PageSkeleton />;

    const needle = search.trim().toLowerCase();
    const matches = (name: string, sku?: string | null) => !needle || name.toLowerCase().includes(needle) || (sku ?? "").toLowerCase().includes(needle);
    const products = data.products.filter(
        (p) => (hidden || p.is_active) && (filter === "all" || filter === p.type) && matches(pick(p.name, locale), p.sku),
    );
    const packagings = filter === "all" || filter === "packaging" ? data.packagings.filter((k) => (hidden || k.is_active) && matches(pick(k.name, locale))) : [];

    // Bouquets and flowers by their category ("Parent › Child"), add-ons apart.
    const groups = new Map<string, typeof products>();
    for (const p of products) {
        const title = p.type === "addon" ? t("addons") : p.category ? [pick(p.category.parent, locale), pick(p.category.name, locale)].filter(Boolean).join(" › ") : t("noCategory");
        groups.set(title, [...(groups.get(title) ?? []), p]);
    }

    const field = (kind: Kind, id: number, price: number, label: string) => {
        const key = keyOf(kind, id);
        const text = typed[key] ?? moneyInput(price);
        const parsed = parseMoney(text);
        const changed = typed[key] !== undefined && parsed !== null && parsed !== price;
        const wrong = typed[key] !== undefined && text.trim() !== "" && parsed === null;
        return (
            <PriceInput
                label={label}
                value={text}
                changed={changed}
                invalid={wrong}
                was={changed ? formatMoney(price) : null}
                disabled={!editable}
                onChange={(next) => setTyped((all) => ({ ...all, [key]: next.replace(/[^\d.,\s]/g, "") }))}
                onReset={() =>
                    setTyped((all) => {
                        const rest = { ...all };
                        delete rest[key];
                        return rest;
                    })
                }
                resetLabel={t("undo")}
            />
        );
    };

    const last = data.last;
    const checkedToday = last?.checked_on === data.today;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title={t("title")} description={t("description")} />

            <div
                className={cn(
                    "flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm",
                    checkedToday ? "border-status-success/30 bg-status-success-muted" : "border-status-warning/40 bg-status-warning-muted",
                )}
            >
                <CheckCheckIcon className={cn("size-5", checkedToday ? "text-status-success-foreground" : "text-status-warning-foreground")} />
                <span className="flex-1 font-medium">
                    {checkedToday
                        ? t("checkedToday", { time: dateTime(last.at).slice(-5), name: last.user?.name ?? "—", count: last.changed })
                        : last
                          ? t("notToday", { date: date(last.checked_on), name: last.user?.name ?? "—" })
                          : t("never")}
                </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-72">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} className="pl-8" />
                </div>
                <ToggleGroup value={[filter]} onValueChange={(v) => v[0] && setFilter(v[0] as Filter)} variant="outline" size="sm" className="flex-wrap">
                    {(["all", "bouquet", "constructor", "addon", "packaging"] as const).map((f) => (
                        <ToggleGroupItem key={f} value={f}>
                            {t(`filters.${f}`)}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
                <label className="flex items-center gap-2 text-sm">
                    <Switch checked={hidden} onCheckedChange={setHidden} />
                    {t("showHidden")}
                </label>
            </div>

            {groups.size === 0 && packagings.length === 0 && <p className="type-meta">{t("nothing")}</p>}

            {[...groups.entries()].map(([title, rows]) => (
                <section key={title} className="flex flex-col gap-2">
                    <h2 className="type-section-title">{title}</h2>
                    <ListFrame className="divide-y">
                        {rows.map((p) => (
                            <div key={p.id} className={cn("flex flex-col gap-3 p-3 sm:flex-row sm:items-center", !p.is_active && "opacity-60")}>
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    {p.photo ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={p.photo} alt="" className="size-11 shrink-0 rounded-md object-cover" />
                                    ) : (
                                        <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                            <ImageIcon className="size-4" />
                                        </span>
                                    )}
                                    <div className="flex min-w-0 flex-col gap-0.5">
                                        <Link href={`/products/${p.id}`} className="truncate font-medium hover:underline">
                                            {pick(p.name, locale)}
                                        </Link>
                                        <span className="flex flex-wrap items-center gap-1.5">
                                            <span className="type-meta">
                                                {p.sku}
                                                {p.stems && ` · ${t("perStem")}`}
                                            </span>
                                            {!p.is_active && <Badge variant="neutral">{t("hidden")}</Badge>}
                                            {p.audience === "partners" && <Badge variant="info">{t("wholesale")}</Badge>}
                                            {p.sale_percent && <Badge variant="warning">−{p.sale_percent}%</Badge>}
                                        </span>
                                    </div>
                                </div>
                                {p.stems ? (
                                    <div className="flex flex-wrap gap-2 sm:justify-end">
                                        {p.stems.length === 0 && <span className="type-meta">{t("noHeights")}</span>}
                                        {p.stems.map((s) => (
                                            <div key={s.id} className={cn("flex flex-col gap-1", !s.is_active && "opacity-60")}>
                                                <span className="type-meta">
                                                    {pick(s.name, locale)}
                                                    {!s.is_active && ` · ${t("off")}`}
                                                </span>
                                                {field("stem", s.id, s.price, `${pick(p.name, locale)}, ${pick(s.name, locale)}`)}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    p.price !== null && field("product", p.id, p.price, pick(p.name, locale))
                                )}
                            </div>
                        ))}
                    </ListFrame>
                </section>
            ))}

            {packagings.length > 0 && (
                <section className="flex flex-col gap-2">
                    <h2 className="type-section-title">{t("packagings")}</h2>
                    <ListFrame className="divide-y">
                        {packagings.map((k) => (
                            <div key={k.id} className={cn("flex items-center gap-3 p-3", !k.is_active && "opacity-60")}>
                                <span className="min-w-0 flex-1 truncate font-medium">{pick(k.name, locale)}</span>
                                {!k.is_active && <Badge variant="neutral">{t("hidden")}</Badge>}
                                {field("packaging", k.id, k.price, pick(k.name, locale))}
                            </div>
                        ))}
                    </ListFrame>
                </section>
            )}

            <CheckHistory />

            {editable && (
                <div className="sticky bottom-0 z-20 rounded-t-xl border bg-background/95 shadow-lg backdrop-blur">
                    <div className="flex flex-wrap items-center gap-3 p-3">
                        <span className="flex-1 text-sm">{changes.length ? t("changedCount", { count: changes.length }) : t("noChanges")}</span>
                        {changes.length > 0 && (
                            <Button variant="ghost" onClick={() => setTyped({})} disabled={save.isPending}>
                                <Undo2Icon /> {t("undoAll")}
                            </Button>
                        )}
                        <Button onClick={() => save.mutate()} disabled={save.isPending || invalid}>
                            <CheckCheckIcon /> {changes.length ? t("saveAndCheck") : t("allRight")}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

/** A price typed in place: the old one shown next to it once changed. */
function PriceInput({
    label,
    value,
    changed,
    invalid,
    was,
    disabled,
    onChange,
    onReset,
    resetLabel,
}: {
    label: string;
    value: string;
    changed: boolean;
    invalid: boolean;
    was: string | null;
    disabled: boolean;
    onChange: (text: string) => void;
    onReset: () => void;
    resetLabel: string;
}) {
    return (
        <div className="flex items-center gap-2">
            {was && (
                <button type="button" onClick={onReset} title={resetLabel} className="type-meta line-through decoration-muted-foreground/60 hover:text-foreground">
                    {was}
                </button>
            )}
            <div className="relative">
                <Input
                    aria-label={label}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    inputMode="decimal"
                    disabled={disabled}
                    aria-invalid={invalid || undefined}
                    className={cn("w-28 pr-7 text-right tabular-nums", changed && "border-status-warning bg-status-warning-muted font-semibold")}
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">₼</span>
            </div>
        </div>
    );
}

/** The last checks: who and when, and what each changed. */
function CheckHistory() {
    const t = useTranslations("prices");
    const locale = useLocale() as ContentLocale;
    const [open, setOpen] = useState<number | null>(null);
    const { data } = useQuery({ queryKey: ["price-checks"], queryFn: async () => (await api<{ data: PriceCheck[] }>("/prices/checks")).data });
    if (!data?.length) return null;

    return (
        <section className="flex flex-col gap-2">
            <h2 className="type-section-title flex items-center gap-2">
                <HistoryIcon className="size-4" /> {t("history")}
            </h2>
            <ListFrame className="divide-y">
                {data.map((check) => (
                    <div key={check.id} className="flex flex-col">
                        <button
                            type="button"
                            onClick={() => setOpen(open === check.id ? null : check.id)}
                            disabled={!check.changed}
                            className="flex items-center gap-3 p-3 text-left text-sm enabled:hover:bg-muted/50"
                        >
                            <span className="w-36 tabular-nums">{dateTime(check.at)}</span>
                            <span className="flex-1 truncate">{check.user?.name ?? "—"}</span>
                            <span className="type-meta">{check.changed ? t("changedCount", { count: check.changed }) : t("noneChanged")}</span>
                            {check.changed > 0 && <ChevronDownIcon className={cn("size-4 transition-transform", open === check.id && "rotate-180")} />}
                        </button>
                        {open === check.id && (
                            <ul className="flex flex-col gap-1 px-3 pb-3 text-sm">
                                {check.changes.map((c) => (
                                    <li key={`${c.kind}:${c.id}`} className="flex items-center gap-2">
                                        <span className="min-w-0 flex-1 truncate">{pick(c.name, locale)}</span>
                                        <span className="type-meta line-through">{formatMoney(c.old)}</span>
                                        <span className={cn("font-medium tabular-nums", c.new > c.old ? "text-status-warning-foreground" : "text-status-success-foreground")}>
                                            {formatMoney(c.new)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                ))}
            </ListFrame>
        </section>
    );
}
