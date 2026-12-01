"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PaletteIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { ColorSwatch, FLOWER_COLORS_KEY, useFlowerColors } from "@/components/flower-color-picker";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, TextField, ToggleList, ToggleRow } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { TranslatableField } from "@/components/translatable-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { FlowerColor } from "@/lib/api/types";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";

export function FlowerColorsScreen() {
  return (
    <RequirePermission permission="products.view">
      <FlowerColors />
    </RequirePermission>
  );
}

/** The shop's colours of flowers: constructors pick from them, names in both languages and swatches come from here. */
function FlowerColors() {
  const t = useTranslations("flowerColors");
  const tc = useTranslations("common");
  const can = useCan();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const [editing, setEditing] = useState<FlowerColor | "new" | null>(null);
  const [deleting, setDeleting] = useState<FlowerColor | null>(null);
  const { data } = useFlowerColors();
  const editable = can("products.update");

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api("/flower-colors/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: FLOWER_COLORS_KEY });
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
            <ListEmpty icon={PaletteIcon} title={t("empty")} description={t("emptyText")} action={add} />
          ) : (
            <SortableList
              ids={data.map((c) => c.id)}
              sortable={editable}
              onMove={(order) => {
                const ids = order.map(Number);
                queryClient.setQueryData<FlowerColor[]>(
                  FLOWER_COLORS_KEY,
                  ids.map((id) => data.find((c) => c.id === id)!),
                );
                reorder.mutate(ids);
              }}
            >
              {data.map((color) => (
                <SortableRow key={color.id} id={color.id} sortable={editable}>
                  {(handle) => (
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      {handle}
                      <button type="button" onClick={() => setEditing(color)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <ColorSwatch hex={color.hex} className="size-8" />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">
                            {pick(color.name, locale)}
                            <span className="ml-2 font-normal text-muted-foreground">{color.name[locale === "az" ? "ru" : "az"]}</span>
                          </span>
                          <span className="type-meta">
                            {color.code} · {t("usedIn", { count: color.products_count ?? 0 })}
                          </span>
                        </span>
                      </button>
                      {!color.is_active && <Badge variant="neutral">{t("hidden")}</Badge>}
                      <RowActions
                        actions={[
                          { label: tc("edit"), icon: PencilIcon, onSelect: () => setEditing(color) },
                          ...(editable ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(color), destructive: true }] : []),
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

      {editing && <ColorDialog key={editing === "new" ? "new" : editing.id} color={editing === "new" ? null : editing} editable={editable} onClose={() => setEditing(null)} />}
      <DeleteDialog
        target={deleting && `/flower-colors/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? pick(deleting.name, locale) : "" })}
        description={t("deleteText")}
        invalidate={[[...FLOWER_COLORS_KEY]]}
        success={t("deleted")}
      />
    </div>
  );
}

function ColorDialog({ color, editable, onClose }: { color: FlowerColor | null; editable: boolean; onClose: () => void }) {
  const t = useTranslations("flowerColors");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const [name, setName] = useState<Translated>(color?.name ?? {});
  const [code, setCode] = useState(color?.code ?? "");
  const [hex, setHex] = useState<string | null>(color ? color.hex : "#E11D48");
  const [active, setActive] = useState(color?.is_active ?? true);
  const [errors, setErrors] = useState<FieldErrors>({});

  const save = useMutation({
    mutationFn: () =>
      api(color ? `/flower-colors/${color.id}` : "/flower-colors", {
        method: color ? "PATCH" : "POST",
        body: JSON.stringify({ name, code: code.trim() || null, hex, is_active: active }),
      }),
    onSuccess: () => {
      toast.success(t("saved"));
      queryClient.invalidateQueries({ queryKey: FLOWER_COLORS_KEY });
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
      title={color ? t("edit") : t("new")}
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
        <TranslatableField label={t("name")} name="name" value={name} onChange={setName} errors={errors} required maxLength={40} className="sm:col-span-2" />
        <Field data-invalid={errors.hex ? true : undefined}>
          <FieldLabel>{t("hex")}</FieldLabel>
          <div className="flex items-center gap-3">
            {hex === null ? (
              <ColorSwatch hex={null} className="size-9" />
            ) : (
              <label className="relative size-9 cursor-pointer overflow-hidden rounded-full border shadow-xs" style={{ backgroundColor: hex }} title={hex}>
                <input type="color" value={hex} onChange={(e) => setHex(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" aria-label={t("hex")} />
              </label>
            )}
            <span className="type-meta font-mono">{hex ?? "—"}</span>
          </div>
          {errors.hex && <FieldError>{errors.hex[0]}</FieldError>}
        </Field>
        <TextField label={t("code")} name="code" value={code} onChange={setCode} errors={errors} hint={t("codeHint")} maxLength={40} placeholder="qirmizi" />
        <ToggleList className="sm:col-span-2">
          <ToggleRow id="color_mix" label={t("mix")} description={t("mixHint")} checked={hex === null} onChange={(mix) => setHex(mix ? null : "#E11D48")} />
          <ToggleRow id="color_active" label={t("active")} description={t("activeHint")} checked={active} onChange={setActive} />
        </ToggleList>
      </fieldset>
    </FormDialog>
  );
}
