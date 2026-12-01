"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ListPlusIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { DateField } from "@/components/date-field";
import { type FieldErrors, SelectField, TextField } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { STOCK_KEY, StockPicker, useStockOptions, useUnit } from "@/components/stock-picker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api/client";
import type { StockDocument, StockDocumentType, StockOption, StockSource, WriteOffReason } from "@/lib/api/types";
import { formatMoney, moneyInput, parseMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { DOCUMENT_ICON } from "../../stock-screen";

const TYPES: StockDocumentType[] = ["receipt", "write_off", "count"];
const REASONS: WriteOffReason[] = ["wilted", "damaged", "used", "other"];

interface LineDraft {
    key: number;
    stock_item_id: number | null;
    quantity: string;
    cost: number | null;
}

let counter = 0;
const blank = (): LineDraft => ({ key: ++counter, stock_item_id: null, quantity: "", cost: null });

export function NewStockDocumentScreen() {
    return (
        <RequirePermission permission="stock.manage">
            <NewDocument />
        </RequirePermission>
    );
}

/**
 * A receipt, a write-off or a count, filled in and posted at once. A count shows what the stock says beside what
 * was found, and the difference it will make.
 */
function NewDocument() {
    const t = useTranslations("stock");
    const tc = useTranslations("common");
    const router = useRouter();
    const queryClient = useQueryClient();
    const params = useSearchParams();
    const asked = params.get("type") as StockDocumentType | null;
    const [type, setType] = useState<StockDocumentType>(asked && TYPES.includes(asked) ? asked : "receipt");
    const [day, setDay] = useState(format(new Date(), "yyyy-MM-dd"));
    const [source, setSource] = useState<StockSource>("purchase");
    const [supplier, setSupplier] = useState("");
    const [reason, setReason] = useState<WriteOffReason>("wilted");
    const [note, setNote] = useState("");
    const [lines, setLines] = useState<LineDraft[]>(() => [blank()]);
    const [errors, setErrors] = useState<FieldErrors>({});
    const { data: options } = useStockOptions();

    const post = useMutation({
        mutationFn: () =>
            api<{ data: StockDocument }>("/stock/documents", {
                method: "POST",
                body: JSON.stringify({
                    type,
                    date: day,
                    ...(type === "receipt" ? { source, supplier: source === "purchase" && supplier.trim() ? supplier.trim() : null } : {}),
                    ...(type === "write_off" ? { reason } : {}),
                    note: note.trim() || null,
                    lines: lines
                        .filter((l) => l.stock_item_id !== null || l.quantity !== "")
                        .map((l) => ({ stock_item_id: l.stock_item_id, quantity: l.quantity === "" ? null : Number(l.quantity), ...(type === "receipt" ? { cost: l.cost } : {}) })),
                }),
            }),
        onSuccess: ({ data }) => {
            toast.success(t("posted", { type: t(`types.${data.type}`), number: data.id }));
            queryClient.invalidateQueries({ queryKey: STOCK_KEY });
            router.push(`/stock/documents/${data.id}`);
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
            else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        },
    });

    if (!options) return <PageSkeleton />;
    const byId = new Map(options.map((o) => [o.id, o]));
    const update = (key: number, patch: Partial<LineDraft>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    const total = lines.reduce((sum, l) => sum + (l.cost ?? 0) * (Number(l.quantity) || 0), 0);
    const Icon = DOCUMENT_ICON[type];
    // A count of everything: every item not yet in the list, found as many as the stock says (then corrected).
    const fillAll = () =>
        setLines((all) => {
            const kept = all.filter((l) => l.stock_item_id !== null);
            const have = new Set(kept.map((l) => l.stock_item_id));
            return [...kept, ...options.filter((o) => o.is_active && !have.has(o.id)).map((o) => ({ ...blank(), stock_item_id: o.id, quantity: String(Math.max(0, o.on_hand)) }))];
        });

    return (
        <form
            className="mx-auto flex w-full max-w-4xl flex-col gap-6"
            onSubmit={(e) => {
                e.preventDefault();
                setErrors({});
                post.mutate();
            }}
        >
            <PageHeader
                back={{ href: "/stock?view=documents", label: t("title") }}
                title={
                    <span className="flex items-center gap-2">
                        <Icon className="size-6 text-muted-foreground" /> {t(`newTitle.${type}`)}
                    </span>
                }
                description={t(`newText.${type}`)}
            >
                <Tabs
                    value={type}
                    onValueChange={(next) => {
                        setType(next as StockDocumentType);
                        setErrors({});
                    }}
                >
                    <TabsList>
                        {TYPES.map((k) => {
                            const TypeIcon = DOCUMENT_ICON[k];
                            return (
                                <TabsTrigger key={k} value={k}>
                                    <TypeIcon /> {t(`types.${k}`)}
                                </TabsTrigger>
                            );
                        })}
                    </TabsList>
                </Tabs>
            </PageHeader>

            <Card>
                <CardContent className="grid gap-4 sm:grid-cols-3">
                    <DateField label={t("date")} name="date" value={day} onChange={setDay} errors={errors} maxDate={new Date()} required />
                    {type === "receipt" && (
                        <>
                            <SelectField
                                label={t("source")}
                                name="source"
                                value={source}
                                onChange={(next) => setSource(next as StockSource)}
                                options={(["purchase", "own"] as const).map((s) => ({ value: s, label: t(`sources.${s}`) }))}
                                errors={errors}
                            />
                            {source === "purchase" && (
                                <TextField label={t("supplier")} name="supplier" value={supplier} onChange={setSupplier} errors={errors} maxLength={120} placeholder={t("supplierPlaceholder")} />
                            )}
                        </>
                    )}
                    {type === "write_off" && (
                        <SelectField
                            label={t("reason")}
                            name="reason"
                            value={reason}
                            onChange={(next) => setReason(next as WriteOffReason)}
                            options={REASONS.map((r) => ({ value: r, label: t(`reasons.${r}`) }))}
                            errors={errors}
                        />
                    )}
                    <Field className="sm:col-span-3">
                        <FieldLabel htmlFor="note">{t("note")}</FieldLabel>
                        <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} placeholder={t("documentNotePlaceholder")} />
                    </Field>
                </CardContent>
            </Card>

            <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">{t("lines")}</h2>
                    {type === "count" && (
                        <Button type="button" variant="outline" size="sm" onClick={fillAll}>
                            <ListPlusIcon /> {t("fillAll")}
                        </Button>
                    )}
                </div>
                {errors.lines && (
                    <Alert variant="destructive">
                        <AlertDescription>{errors.lines[0]}</AlertDescription>
                    </Alert>
                )}
                {options.length === 0 && (
                    <Alert>
                        <AlertDescription>{t("noItemsYetText")}</AlertDescription>
                    </Alert>
                )}
                <div className="flex flex-col gap-2">
                    {lines.map((line, index) => (
                        <Line
                            key={line.key}
                            line={line}
                            index={index}
                            type={type}
                            options={options}
                            item={line.stock_item_id !== null ? byId.get(line.stock_item_id) : undefined}
                            errors={errors}
                            onChange={(patch) => update(line.key, patch)}
                            onRemove={lines.length > 1 ? () => setLines((all) => all.filter((l) => l.key !== line.key)) : undefined}
                        />
                    ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button type="button" variant="outline" onClick={() => setLines((all) => [...all, blank()])}>
                        <PlusIcon /> {t("addLine")}
                    </Button>
                    {type === "receipt" && total > 0 && (
                        <span className="text-sm">
                            {t("total")}: <span className="font-semibold tabular-nums">{formatMoney(total)}</span>
                        </span>
                    )}
                </div>
            </section>

            <div className="flex justify-end gap-2 border-t pt-4">
                <Button type="button" variant="outline" onClick={() => router.back()}>
                    {tc("cancel")}
                </Button>
                <Button type="submit" disabled={post.isPending}>
                    {post.isPending ? tc("saving") : t(`post.${type}`)}
                </Button>
            </div>
        </form>
    );
}

function Line({
    line,
    index,
    type,
    options,
    item,
    errors,
    onChange,
    onRemove,
}: {
    line: LineDraft;
    index: number;
    type: StockDocumentType;
    options: StockOption[];
    item: StockOption | undefined;
    errors: FieldErrors;
    onChange: (patch: Partial<LineDraft>) => void;
    onRemove?: () => void;
}) {
    const t = useTranslations("stock");
    const unit = useUnit();
    const [costText, setCostText] = useState(moneyInput(line.cost));
    const messages = Object.entries(errors)
        .filter(([field]) => field.startsWith(`lines.${index}.`))
        .flatMap(([, list]) => list);
    const found = line.quantity === "" ? null : Number(line.quantity);
    const difference = type === "count" && item && found !== null ? found - item.on_hand : null;

    return (
        <div className={cn("flex flex-col gap-2 rounded-xl border bg-card p-3", messages.length > 0 && "border-destructive/60")}>
            <div className="flex flex-wrap items-end gap-3">
                <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm">
                    <span className="font-medium">{t("item")}</span>
                    <StockPicker value={line.stock_item_id} onChange={(id) => onChange({ stock_item_id: id })} options={options} invalid={!!errors[`lines.${index}.stock_item_id`]} />
                </label>
                {type === "count" && (
                    <div className="flex w-28 flex-col gap-1.5 text-sm">
                        <span className="font-medium">{t("expected")}</span>
                        <span className="flex h-8 items-center tabular-nums text-muted-foreground">{item ? unit(item.on_hand, item.unit) : "—"}</span>
                    </div>
                )}
                <label className="flex w-32 flex-col gap-1.5 text-sm">
                    <span className="font-medium">{type === "count" ? t("found") : t("quantity")}</span>
                    <Input
                        value={line.quantity}
                        onChange={(e) => onChange({ quantity: e.target.value.replace(/\D/g, "").slice(0, 7) })}
                        inputMode="numeric"
                        className="tabular-nums"
                        aria-invalid={!!errors[`lines.${index}.quantity`] || undefined}
                        placeholder="0"
                    />
                </label>
                {type === "count" && (
                    <div className="flex w-28 flex-col gap-1.5 text-sm">
                        <span className="font-medium">{t("difference")}</span>
                        <span
                            className={cn(
                                "flex h-8 items-center font-semibold tabular-nums",
                                difference !== null && difference > 0 && "text-status-success-foreground",
                                difference !== null && difference < 0 && "text-destructive",
                            )}
                        >
                            {difference === null ? "—" : difference === 0 ? "0" : `${difference > 0 ? "+" : "−"}${Math.abs(difference)}`}
                        </span>
                    </div>
                )}
                {type === "receipt" && (
                    <label className="flex w-32 flex-col gap-1.5 text-sm">
                        <span className="font-medium">{t("costEach")}</span>
                        <Input
                            value={costText}
                            onChange={(e) => {
                                setCostText(e.target.value);
                                onChange({ cost: parseMoney(e.target.value) });
                            }}
                            inputMode="decimal"
                            className="tabular-nums"
                            placeholder={item?.cost != null ? moneyInput(item.cost) : "₼"}
                        />
                    </label>
                )}
                {type !== "count" && item && <span className="type-meta pb-2 tabular-nums">{t("nowHave", { value: unit(item.on_hand, item.unit) })}</span>}
                {onRemove && (
                    <Button type="button" variant="ghost" size="icon-sm" className="mb-0.5" aria-label={t("removeLine")} onClick={onRemove}>
                        <Trash2Icon />
                    </Button>
                )}
            </div>
            {messages.length > 0 && <p className="text-sm text-destructive">{messages[0]}</p>}
        </div>
    );
}
