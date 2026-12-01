"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, SelectField, TextField, ToggleList, ToggleRow, orNull } from "@/components/form-fields";
import { MoneyField } from "@/components/money-field";
import { STOCK_KEY } from "@/components/stock-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api/client";
import type { StockItem, StockKind, StockUnit } from "@/lib/api/types";

export const STOCK_KINDS: StockKind[] = ["flower", "greenery", "packaging", "goods", "supply"];
export const STOCK_UNITS: StockUnit[] = ["stem", "branch", "piece", "sheet", "meter"];
/** The unit a new item of each kind is counted in, until changed. */
const UNIT_OF: Record<StockKind, StockUnit> = { flower: "stem", greenery: "branch", packaging: "sheet", goods: "piece", supply: "piece" };

/** Adds or changes a stock item. */
export function StockItemDialog({ item, editable, onClose, onSaved }: { item: StockItem | null; editable: boolean; onClose: () => void; onSaved?: (item: StockItem) => void }) {
    const t = useTranslations("stock");
    const tc = useTranslations("common");
    const queryClient = useQueryClient();
    const [name, setName] = useState(item?.name ?? "");
    const [kind, setKind] = useState<StockKind>(item?.kind ?? "flower");
    const [unit, setUnit] = useState<StockUnit>(item?.unit ?? "stem");
    const [sku, setSku] = useState(item?.sku ?? "");
    const [min, setMin] = useState(item?.min_quantity != null ? String(item.min_quantity) : "");
    const [cost, setCost] = useState<number | null>(item?.cost ?? null);
    const [note, setNote] = useState(item?.note ?? "");
    const [active, setActive] = useState(item?.is_active ?? true);
    const [errors, setErrors] = useState<FieldErrors>({});

    const save = useMutation({
        mutationFn: () =>
            api<{ data: StockItem }>(item ? `/stock/items/${item.id}` : "/stock/items", {
                method: item ? "PATCH" : "POST",
                body: JSON.stringify({ name, kind, unit, sku: orNull(sku), min_quantity: min.trim() === "" ? null : Number(min), cost, note: orNull(note), is_active: active }),
            }),
        onSuccess: ({ data }) => {
            toast.success(t("itemSaved"));
            queryClient.invalidateQueries({ queryKey: STOCK_KEY });
            onSaved?.(data);
            onClose();
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
            else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        },
    });

    return (
        <FormDialog
            open
            onClose={onClose}
            title={item ? t("editItem") : t("newItem")}
            description={t("itemDescription")}
            onSubmit={() => {
                setErrors({});
                save.mutate();
            }}
            footer={
                <>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {tc("cancel")}
                    </Button>
                    {editable && (
                        <Button type="submit" disabled={save.isPending}>
                            {save.isPending ? tc("saving") : tc("save")}
                        </Button>
                    )}
                </>
            }
        >
            <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2">
                <TextField
                    label={t("name")}
                    name="name"
                    value={name}
                    onChange={setName}
                    errors={errors}
                    required
                    maxLength={120}
                    placeholder={t("namePlaceholder")}
                    className="sm:col-span-2"
                    autoFocus
                />
                <SelectField
                    label={t("kind")}
                    name="kind"
                    value={kind}
                    onChange={(next) => {
                        const value = next as StockKind;
                        // A new item: the unit follows the kind until it is chosen by hand.
                        if (!item && unit === UNIT_OF[kind]) setUnit(UNIT_OF[value]);
                        setKind(value);
                    }}
                    options={STOCK_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))}
                    errors={errors}
                />
                <SelectField
                    label={t("unit")}
                    name="unit"
                    value={unit}
                    onChange={(next) => setUnit(next as StockUnit)}
                    options={STOCK_UNITS.map((u) => ({ value: u, label: t(`units.${u}`) }))}
                    errors={errors}
                    hint={t("unitHint")}
                />
                <TextField
                    label={t("minQuantity")}
                    name="min_quantity"
                    value={min}
                    onChange={(value) => setMin(value.replace(/\D/g, ""))}
                    errors={errors}
                    inputMode="numeric"
                    suffix={t(`unitShort.${unit}`)}
                    hint={t("minQuantityHint")}
                />
                <MoneyField label={t("cost")} name="cost" value={cost} onChange={setCost} errors={errors} hint={t("costHint")} />
                <TextField label={t("sku")} name="sku" value={sku} onChange={setSku} errors={errors} maxLength={40} inputClassName="font-mono" />
                <Field className="sm:col-span-2">
                    <FieldLabel htmlFor="note">{t("note")}</FieldLabel>
                    <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} />
                </Field>
                <ToggleList className="sm:col-span-2">
                    <ToggleRow id="item_active" label={t("active")} description={t("activeHint")} checked={active} onChange={setActive} />
                </ToggleList>
            </fieldset>
        </FormDialog>
    );
}
