"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ClockIcon, EyeIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DateField } from "@/components/date-field";
import { DeleteDialog } from "@/components/delete-dialog";
import { FilterSelect } from "@/components/filter-select";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, SelectField, TextField, ToggleList, ToggleRow } from "@/components/form-fields";
import { MoneyField } from "@/components/money-field";
import { PageSkeleton } from "@/components/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { DeliveryDay, DeliverySlot } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { SLOTS_KEY, TIMES, useSlots, useZones } from "./use-delivery";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

/** Time windows, and a check of what a customer sees for a day and a zone. */
export function SlotsTab() {
  const t = useTranslations("delivery");
  const tc = useTranslations("common");
  const can = useCan();
  const { data } = useSlots();
  const [editing, setEditing] = useState<DeliverySlot | "new" | null>(null);
  const [deleting, setDeleting] = useState<DeliverySlot | null>(null);
  const editable = can("delivery.manage");
  const days = useWeekdayLabels();

  if (!data) return <PageSkeleton />;
  const add = editable && (
    <Button onClick={() => setEditing("new")}>
      <PlusIcon /> {t("addSlot")}
    </Button>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="type-meta">{t("slotsHint")}</p>
          {add}
        </div>
        <ListFrame>
          {data.length === 0 ? (
            <ListEmpty icon={ClockIcon} title={t("noSlots")} description={t("noSlotsText")} />
          ) : (
            <div className="divide-y">
              {data.map((slot) => (
                <div key={slot.id} className="flex items-center gap-3 px-3 py-2.5">
                  <button type="button" onClick={() => setEditing(slot)} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                    <span className={cn("w-28 font-semibold tabular-nums", !slot.is_active && "text-muted-foreground")}>
                      {slot.starts_at}–{slot.ends_at}
                    </span>
                    <span className="flex gap-1">
                      {WEEKDAYS.map((d) => (
                        <span key={d} className={cn("flex size-6 items-center justify-center rounded text-[11px]", slot.weekdays.includes(d) ? "bg-primary/10 font-medium text-foreground" : "text-muted-foreground/40")}>
                          {days.short[d - 1]}
                        </span>
                      ))}
                    </span>
                  </button>
                  <span className="hidden items-center gap-2 sm:flex">
                    {slot.price > 0 && <Badge variant="warning">+{formatMoney(slot.price)}</Badge>}
                    {slot.capacity && <span className="type-meta">{t("capacityShort", { count: slot.capacity })}</span>}
                    {!slot.is_active && <Badge variant="neutral">{t("off")}</Badge>}
                  </span>
                  <RowActions
                    actions={[
                      { label: tc("edit"), icon: PencilIcon, onSelect: () => setEditing(slot) },
                      ...(editable ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(slot), destructive: true }] : []),
                    ]}
                  />
                </div>
              ))}
            </div>
          )}
        </ListFrame>
      </div>
      <SchedulePreview />

      {editing && <SlotDialog key={editing === "new" ? "new" : editing.id} slot={editing === "new" ? null : editing} editable={editable} onClose={() => setEditing(null)} />}
      <DeleteDialog
        target={deleting && `/delivery/slots/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteSlotTitle", { slot: deleting ? `${deleting.starts_at}–${deleting.ends_at}` : "" })}
        description={t("deleteSlotText")}
        invalidate={[[...SLOTS_KEY]]}
        success={t("slotDeleted")}
      />
    </div>
  );
}

/** Weekday names, Monday first, from the panel's date locale. */
function useWeekdayLabels() {
  const t = useTranslations("delivery");
  return { short: t("weekdaysShort").split(","), long: t("weekdaysLong").split(",") };
}

function SlotDialog({ slot, editable, onClose }: { slot: DeliverySlot | null; editable: boolean; onClose: () => void }) {
  const t = useTranslations("delivery");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const days = useWeekdayLabels();
  const [from, setFrom] = useState(slot?.starts_at ?? "10:00");
  const [to, setTo] = useState(slot?.ends_at ?? "12:00");
  const [weekdays, setWeekdays] = useState<number[]>(slot?.weekdays ?? WEEKDAYS);
  const [price, setPrice] = useState<number | null>(slot?.price ?? 0);
  const [capacity, setCapacity] = useState(slot?.capacity ? String(slot.capacity) : "");
  const [active, setActive] = useState(slot?.is_active ?? true);
  const [errors, setErrors] = useState<FieldErrors>({});

  const save = useMutation({
    mutationFn: () =>
      api(slot ? `/delivery/slots/${slot.id}` : "/delivery/slots", {
        method: slot ? "PATCH" : "POST",
        body: JSON.stringify({ starts_at: from, ends_at: to, weekdays, price: price ?? 0, capacity: capacity ? Number(capacity) : null, is_active: active }),
      }),
    onSuccess: () => {
      toast.success(t("slotSaved"));
      queryClient.invalidateQueries({ queryKey: SLOTS_KEY });
      queryClient.invalidateQueries({ queryKey: ["delivery", "schedule"] });
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
      else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });
  const times = TIMES.map((time) => ({ value: time, label: time }));

  return (
    <FormDialog
      open
      onClose={onClose}
      title={slot ? t("editSlot") : t("newSlot")}
      description={t("slotDialogHint")}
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
        <SelectField label={t("from")} name="starts_at" value={from} onChange={setFrom} options={times.slice(0, -1)} errors={errors} />
        <SelectField label={t("to")} name="ends_at" value={to} onChange={setTo} options={times.filter((o) => o.value > from)} errors={errors} />
        <Field className="sm:col-span-2">
          <FieldLabel>{t("weekdays")}</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((d) => {
              const on = weekdays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={days.long[d - 1]}
                  onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d].sort())}
                  className={cn("h-9 w-11 rounded-lg border text-sm transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
                >
                  {days.short[d - 1]}
                </button>
              );
            })}
          </div>
          {errors.weekdays && <FieldError>{errors.weekdays[0]}</FieldError>}
        </Field>
        <MoneyField label={t("slotPrice")} name="price" value={price} onChange={setPrice} errors={errors} hint={t("slotPriceHint")} />
        <TextField label={t("capacity")} name="capacity" value={capacity} onChange={(v) => setCapacity(v.replace(/\D/g, "").slice(0, 4))} errors={errors} inputMode="numeric" placeholder={t("noLimit")} hint={t("capacityHint")} />
        <ToggleList className="sm:col-span-2">
          <ToggleRow id="slot_active" label={t("slotActive")} description={t("slotActiveHint")} checked={active} onChange={setActive} />
        </ToggleList>
      </fieldset>
    </FormDialog>
  );
}

/** "How the customer sees it": the windows of a chosen day for a chosen zone, right now. */
function SchedulePreview() {
  const t = useTranslations("delivery");
  const locale = useLocale() as ContentLocale;
  const zones = useZones();
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [zone, setZone] = useState("none");
  const { data } = useQuery({
    queryKey: ["delivery", "schedule", date, zone],
    queryFn: async () => (await api<{ data: DeliveryDay }>(`/delivery/schedule?date=${date}${zone !== "none" ? `&zone_id=${zone}` : ""}`)).data,
    enabled: !!date,
  });

  return (
    <div className="flex h-fit flex-col gap-3 rounded-xl border bg-card p-4">
      <span className="flex items-center gap-2 text-sm font-medium">
        <EyeIcon className="size-4 text-muted-foreground" /> {t("previewTitle")}
      </span>
      <DateField label={t("previewDate")} name="preview_date" value={date} onChange={setDate} />
      <FilterSelect
        label={t("previewZone")}
        value={zone}
        onChange={setZone}
        className="w-full"
        options={[{ value: "none", label: t("anyZone") }, ...(zones.data ?? []).map((z) => ({ value: String(z.id), label: pick(z.name, locale) }))]}
      />
      {data && (
        <div className="flex flex-col gap-1.5">
          {data.closed && <p className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive">{t("closedDay", { reason: pick(data.reason, locale) || "—" })}</p>}
          {data.slots.length === 0 && !data.closed && <p className="type-meta">{t("noSlotsThatDay")}</p>}
          {data.slots.map((slot) => (
            <div key={slot.id} className={cn("flex items-center justify-between rounded-lg border px-3 py-2 text-sm", !slot.available && "bg-muted/50 text-muted-foreground")}>
              <span className={cn("tabular-nums", slot.available && "font-medium")}>
                {slot.from}–{slot.to}
              </span>
              <span className="type-meta">{slot.available ? (slot.price ? `+${formatMoney(slot.price)}` : t("open")) : t(`why.${slot.reason ?? "closed"}`)}</span>
            </div>
          ))}
        </div>
      )}
      <p className="type-meta">{t("previewHint")}</p>
    </div>
  );
}
