"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GiftIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, ToggleList, ToggleRow } from "@/components/form-fields";
import { ImageUpload } from "@/components/image-upload";
import { MoneyField } from "@/components/money-field";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { TranslatableField } from "@/components/translatable-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { StockPicker, useStockOptions } from "@/components/stock-picker";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { Packaging } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";

const KEY = ["packagings"] as const;

export function PackagingsScreen() {
  return (
    <RequirePermission permission="products.view">
      <Packagings />
    </RequirePermission>
  );
}

/** The wrappings constructor bouquets offer, in the order they are shown, with their price and photo. */
function Packagings() {
  const t = useTranslations("packagings");
  const tc = useTranslations("common");
  const can = useCan();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const [editing, setEditing] = useState<Packaging | "new" | null>(null);
  const [deleting, setDeleting] = useState<Packaging | null>(null);
  const { data } = useQuery({ queryKey: KEY, queryFn: async () => (await api<{ data: Packaging[] }>("/packagings")).data });
  const editable = can("products.update");

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api("/packagings/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: KEY });
    },
  });

  if (!data) return <PageSkeleton />;
  const add = editable && (
    <Button onClick={() => setEditing("new")}>
      <PlusIcon /> {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} actions={add} />
      <div className="flex flex-col gap-3">
        <ListFrame>
          {data.length === 0 ? (
            <ListEmpty icon={GiftIcon} title={t("empty")} description={t("emptyText")} action={add} />
          ) : (
            <SortableList
              ids={data.map((p) => p.id)}
              sortable={editable}
              onMove={(order) => {
                const ids = order.map(Number);
                queryClient.setQueryData<Packaging[]>(KEY, ids.map((id) => data.find((p) => p.id === id)!));
                reorder.mutate(ids);
              }}
            >
              {data.map((packaging) => (
                <SortableRow key={packaging.id} id={packaging.id} sortable={editable}>
                  {(handle) => (
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      {handle}
                      <button type="button" onClick={() => setEditing(packaging)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        {packaging.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={packaging.image.conversions.thumb ?? packaging.image.url} alt="" className="size-11 rounded-lg object-cover" />
                        ) : (
                          <span className="flex size-11 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <GiftIcon className="size-4" />
                          </span>
                        )}
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{pick(packaging.name, locale)}</span>
                          <span className="type-meta">{t("usedIn", { count: packaging.products_count ?? 0 })}</span>
                        </span>
                      </button>
                      {!packaging.is_active && <Badge variant="neutral">{t("hidden")}</Badge>}
                      <span className="w-24 text-right font-medium tabular-nums">{packaging.price ? `+${formatMoney(packaging.price)}` : t("free")}</span>
                      <RowActions
                        actions={[
                          { label: tc("edit"), icon: PencilIcon, onSelect: () => setEditing(packaging) },
                          ...(editable ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(packaging), destructive: true }] : []),
                        ]}
                      />
                    </div>
                  )}
                </SortableRow>
              ))}
            </SortableList>
          )}
        </ListFrame>
        {editable && data.length > 1 && <p className="type-meta">{t("dragHint")}</p>}
      </div>

      {editing && <PackagingDialog key={editing === "new" ? "new" : editing.id} packaging={editing === "new" ? null : editing} editable={editable} onClose={() => setEditing(null)} />}
      <DeleteDialog
        target={deleting && `/packagings/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? pick(deleting.name, locale) : "" })}
        description={t("deleteText")}
        invalidate={[[...KEY]]}
        success={t("deleted")}
      />
    </div>
  );
}

function PackagingDialog({ packaging, editable, onClose }: { packaging: Packaging | null; editable: boolean; onClose: () => void }) {
  const t = useTranslations("packagings");
  const ts = useTranslations("stock");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState(packaging);
  const [name, setName] = useState<Translated>(packaging?.name ?? {});
  const [price, setPrice] = useState<number | null>(packaging?.price ?? 0);
  const [active, setActive] = useState(packaging?.is_active ?? true);
  const [stockItem, setStockItem] = useState<number | null>(packaging?.stock_item_id ?? null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const stock = useStockOptions();

  const save = useMutation({
    mutationFn: () =>
      api<{ data: Packaging }>(current ? `/packagings/${current.id}` : "/packagings", {
        method: current ? "PATCH" : "POST",
        body: JSON.stringify({ name, price: price ?? 0, stock_item_id: stockItem, is_active: active }),
      }),
    onSuccess: ({ data }) => {
      toast.success(t("saved"));
      queryClient.invalidateQueries({ queryKey: KEY });
      if (current) onClose();
      else setCurrent(data);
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
      title={current ? t("edit") : t("new")}
      description={t("description")}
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
        <TranslatableField label={t("name")} name="name" value={name} onChange={setName} errors={errors} required maxLength={60} className="sm:col-span-2" />
        <MoneyField label={t("price")} name="price" value={price} onChange={setPrice} errors={errors} hint={t("priceHint")} />
        <Field>
          <FieldLabel>{t("image")}</FieldLabel>
          {current ? (
            <ImageUpload<{ data: Packaging }>
              image={current.image}
              endpoint={`/packagings/${current.id}/image`}
              aspect="aspect-square"
              preview="thumb"
              className="max-w-40"
              hint={t("imageHint")}
              onUploaded={({ data }) => {
                setCurrent(data);
                queryClient.invalidateQueries({ queryKey: KEY });
              }}
              onRemove={async () => {
                await api(`/packagings/${current.id}/image`, { method: "DELETE" });
                setCurrent({ ...current, image: null });
                queryClient.invalidateQueries({ queryKey: KEY });
              }}
            />
          ) : (
            <p className="type-meta rounded-lg border border-dashed p-3">{t("imageAfterSave")}</p>
          )}
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel>{ts("packagingStock")}</FieldLabel>
          <StockPicker value={stockItem} onChange={setStockItem} options={stock.data ?? []} placeholder={ts("none")} clearLabel={ts("none")} onClear={() => setStockItem(null)} />
          <FieldDescription>{ts("packagingStockHint")}</FieldDescription>
        </Field>
        <ToggleList className="sm:col-span-2">
          <ToggleRow id="packaging_active" label={t("active")} description={t("activeHint")} checked={active} onChange={setActive} />
        </ToggleList>
      </fieldset>
    </FormDialog>
  );
}
