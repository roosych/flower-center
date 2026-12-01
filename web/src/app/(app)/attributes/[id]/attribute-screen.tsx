"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeIcon, FilterIcon, ListIcon, PlusIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { type FieldErrors, TextField, ToggleList, ToggleRow } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SettingsSection } from "@/components/settings-section";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { TranslatableField } from "@/components/translatable-field";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { AttributeType, ProductAttribute } from "@/lib/api/types";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { ATTRIBUTES_KEY, ATTRIBUTE_TYPES } from "../use-attributes";

export function AttributeScreen({ id }: { id: string }) {
  const creating = id === "new";
  return (
    <RequirePermission permission={creating ? "attributes.create" : "attributes.view"}>
      <AttributeLoader id={creating ? null : Number(id)} />
    </RequirePermission>
  );
}

function AttributeLoader({ id }: { id: number | null }) {
  const attribute = useQuery({
    queryKey: [...ATTRIBUTES_KEY, id],
    queryFn: async () => (await api<{ data: ProductAttribute }>(`/attributes/${id}`)).data,
    enabled: id !== null,
  });
  if (id !== null && !attribute.data) return <PageSkeleton />;

  return <AttributeForm key={attribute.data?.updated_at ?? "new"} attribute={attribute.data ?? null} />;
}

/** A value row being edited; `key` keeps new rows apart until they get an id. */
type ValueDraft = { key: string; id?: number; name: Translated; code: string };

let nextKey = 0;
const newValue = (): ValueDraft => ({ key: `new-${++nextKey}`, name: {}, code: "" });

/**
 * A product characteristic: its name and kind, the code used in filter addresses, whether it is a filter
 * and shown on the product page, and its values in order.
 */
function AttributeForm({ attribute }: { attribute: ProductAttribute | null }) {
  const t = useTranslations("attributes");
  const ts = useTranslations("showcase");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const [name, setName] = useState<Translated>(attribute?.name ?? {});
  const [type, setType] = useState<AttributeType>(attribute?.type ?? "select");
  const [code, setCode] = useState(attribute?.code ?? "");
  const [unit, setUnit] = useState<Translated | null>(attribute?.unit ?? null);
  const [filterable, setFilterable] = useState(attribute?.is_filterable ?? true);
  const [visible, setVisible] = useState(attribute?.is_visible ?? true);
  const [values, setValues] = useState<ValueDraft[]>(
    () => attribute?.values.map((v) => ({ key: String(v.id), id: v.id, name: v.name, code: v.code })) ?? [newValue()],
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editable = can(attribute ? "attributes.update" : "attributes.create");
  const hasValues = type !== "number";
  const setValue = (key: string, patch: Partial<ValueDraft>) => setValues((all) => all.map((v) => (v.key === key ? { ...v, ...patch } : v)));

  const save = useMutation({
    mutationFn: () =>
      api<{ data: ProductAttribute }>(attribute ? `/attributes/${attribute.id}` : "/attributes", {
        method: attribute ? "PATCH" : "POST",
        body: JSON.stringify({
          name,
          type,
          code: code.trim() || null,
          is_filterable: filterable,
          is_visible: visible,
          ...(hasValues
            ? { values: values.filter((v) => v.id || v.name.az?.trim() || v.name.ru?.trim()).map((v) => ({ id: v.id, name: v.name, code: v.code.trim() || null })) }
            : { unit }),
        }),
      }),
    onSuccess: ({ data }) => {
      queryClient.invalidateQueries({ queryKey: ATTRIBUTES_KEY, exact: true });
      queryClient.setQueryData([...ATTRIBUTES_KEY, data.id], data);
      if (attribute) toast.success(ts("saved"));
      else {
        toast.success(t("created"));
        router.replace(`/attributes/${data.id}`);
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) {
        setErrors(error.errors);
        toast.error(ts("fixErrors"));
      } else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  const remove = useMutation({
    mutationFn: () => api(`/attributes/${attribute!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("deleted"));
      queryClient.invalidateQueries({ queryKey: ATTRIBUTES_KEY });
      router.replace("/attributes");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });

  const submit = editable && (
    <Button type="submit" disabled={save.isPending}>
      {save.isPending ? tc("saving") : attribute ? tc("save") : ts("create")}
    </Button>
  );
  // A number stays a number, a list stays a list (see the API's rules).
  const allowed = (kind: AttributeType) => !attribute || (attribute.type === "number") === (kind === "number");
  const example = values.find((v) => v.code)?.code || "red";

  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setErrors({});
        save.mutate();
      }}
    >
      <PageHeader back={{ href: "/attributes", label: t("title") }} title={attribute ? pick(attribute.name, locale) : t("new")} actions={submit} />

      <fieldset disabled={!editable} className="contents">
        <SettingsSection icon={SlidersHorizontalIcon} title={t("main")} description={t("mainHint")}>
          <TranslatableField label={t("name")} name="name" value={name} onChange={setName} errors={errors} required maxLength={60} placeholder={t("namePlaceholder")} className="sm:col-span-2" />
          <Field className="sm:col-span-2">
            <FieldLabel>{t("type")}</FieldLabel>
            <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
              {ATTRIBUTE_TYPES.map(({ type: kind, icon: Icon }) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={type === kind}
                  disabled={!allowed(kind)}
                  onClick={() => setType(kind)}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-40",
                    type === kind && "border-primary bg-primary/5 ring-1 ring-primary",
                  )}
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">{t(`types.${kind}.label`)}</span>
                    <span className="type-meta">{t(`types.${kind}.hint`)}</span>
                  </span>
                </button>
              ))}
            </div>
            {errors.type && <FieldError>{errors.type[0]}</FieldError>}
          </Field>
          <TextField
            label={t("code")}
            name="code"
            value={code}
            onChange={(value) => setCode(value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
            errors={errors}
            placeholder={t("codeAuto")}
            hint={t("codeHint", { example: `?${code || "uslub"}=${hasValues ? example : "10-50"}` })}
            maxLength={40}
            inputClassName="font-mono"
          />
          {!hasValues && <TranslatableField label={t("unit")} name="unit" value={unit} onChange={setUnit} errors={errors} maxLength={20} placeholder={t("unitPlaceholder")} />}
          <ToggleList className="sm:col-span-2">
            <ToggleRow id="is_filterable" icon={FilterIcon} label={t("filterableLabel")} description={t("filterableHint")} checked={filterable} onChange={setFilterable} />
            <ToggleRow id="is_visible" icon={EyeIcon} label={t("visibleLabel")} description={t("visibleHint")} checked={visible} onChange={setVisible} />
          </ToggleList>
        </SettingsSection>

        {hasValues && (
          <SettingsSection icon={ListIcon} title={t("values")} description={t("valuesHint")} className="sm:grid-cols-1">
            {errors.values && <FieldError>{errors.values[0]}</FieldError>}
            <div className="hidden grid-cols-[1.75rem_1fr_1fr_9rem_2rem] gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid">
              <span />
              <span>AZ *</span>
              <span>RU</span>
              <span>{t("valueCode")}</span>
              <span />
            </div>
            <SortableList ids={values.map((v) => v.key)} sortable={editable} onMove={(order) => setValues(order.map((key) => values.find((v) => v.key === key)!))} className="flex flex-col gap-2">
              {values.map((value, index) => {
                const error = (field: string) => errors[`values.${index}.${field}`]?.[0];
                const rowError = error("name.az") ?? error("code");
                return (
                  <SortableRow key={value.key} id={value.key} sortable={editable} className="rounded-lg bg-card">
                    {(handle) => (
                      <div className="flex flex-col gap-1">
                        <div className="grid grid-cols-[1.75rem_1fr_2rem] items-center gap-2 sm:grid-cols-[1.75rem_1fr_1fr_9rem_2rem]">
                          {handle ?? <span />}
                          <div className="flex items-center gap-2">
                            <Input
                              value={value.name.az ?? ""}
                              onChange={(event) => setValue(value.key, { name: { ...value.name, az: event.target.value } })}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" && index === values.length - 1) {
                                  event.preventDefault();
                                  setValues((all) => [...all, newValue()]);
                                }
                              }}
                              placeholder={t("valuePlaceholder")}
                              aria-label={`${t("valueName")} AZ`}
                              aria-invalid={error("name.az") ? true : undefined}
                              maxLength={60}
                              lang="az"
                            />
                          </div>
                          <Input
                            value={value.name.ru ?? ""}
                            onChange={(event) => setValue(value.key, { name: { ...value.name, ru: event.target.value } })}
                            placeholder={value.name.az || "RU"}
                            aria-label={`${t("valueName")} RU`}
                            maxLength={60}
                            lang="ru"
                            className="col-start-2 sm:col-start-auto"
                          />
                          <Input
                            value={value.code}
                            onChange={(event) => setValue(value.key, { code: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
                            placeholder={t("codeAutoShort")}
                            aria-label={t("valueCode")}
                            aria-invalid={error("code") ? true : undefined}
                            maxLength={60}
                            className="col-start-2 font-mono sm:col-start-auto"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("removeValue")}
                            onClick={() => setValues((all) => all.filter((v) => v.key !== value.key))}
                            className="col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto"
                          >
                            <XIcon />
                          </Button>
                        </div>
                        {rowError && <p className="pl-9 text-sm text-destructive">{rowError}</p>}
                      </div>
                    )}
                  </SortableRow>
                );
              })}
            </SortableList>
            {editable && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setValues((all) => [...all, newValue()])}>
                  <PlusIcon /> {t("addValue")}
                </Button>
                <span className="type-meta">{t("valuesTip")}</span>
              </div>
            )}
          </SettingsSection>
        )}
      </fieldset>

      <div className="flex items-center justify-end gap-2">
        {attribute && can("attributes.delete") && (
          <>
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              {tc("delete")}
            </Button>
            <ConfirmDelete
              open={confirmDelete}
              onOpenChange={setConfirmDelete}
              title={t("deleteTitle", { name: pick(attribute.name, locale) })}
              description={t("deleteText")}
              pending={remove.isPending}
              onConfirm={() => remove.mutate()}
            />
          </>
        )}
        {submit}
      </div>
    </form>
  );
}
