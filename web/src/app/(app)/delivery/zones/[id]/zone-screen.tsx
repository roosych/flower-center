"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleIcon, EyeIcon, EyeOffIcon, PentagonIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { type FieldErrors, SelectField, ToggleList, ToggleRow } from "@/components/form-fields";
import { MoneyField } from "@/components/money-field";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { TranslatableField } from "@/components/translatable-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type ZoneDrawing, ZoneMap, zoneRing } from "@/components/zone-map";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { DeliveryZone, LngLat } from "@/lib/api/types";
import { formatDistance } from "@/lib/geo";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { useLeadLabel } from "../../delivery-screen";
import { LEAD_TIMES, ZONES_KEY, ZONE_COLORS, useZones } from "../../use-delivery";

export function ZoneScreen({ id }: { id: string }) {
  const creating = id === "new";
  return (
    <RequirePermission permission={creating ? "delivery.manage" : "delivery.view"}>
      <ZoneLoader id={creating ? null : Number(id)} />
    </RequirePermission>
  );
}

function ZoneLoader({ id }: { id: number | null }) {
  const zones = useZones();
  const zone = useQuery({
    queryKey: [...ZONES_KEY, id],
    queryFn: async () => (await api<{ data: DeliveryZone }>(`/delivery/zones/${id}`)).data,
    enabled: id !== null,
  });
  if (!zones.data || (id !== null && !zone.data)) return <PageSkeleton />;

  return <ZoneForm key={zone.data?.id ?? "new"} zone={zone.data ?? null} others={zones.data.filter((z) => z.id !== id)} />;
}

function initialDrawing(zone: DeliveryZone | null, color: string): ZoneDrawing {
  if (zone?.shape === "polygon") return { shape: "polygon", points: zone.polygon ?? [], color };
  return { shape: "circle", center: zone?.center_lat != null ? [zone.center_lng!, zone.center_lat] : null, radius: zone?.radius_m ?? 3000, color };
}

/**
 * One delivery zone: drawn on the map (a circle or a polygon), with its price, free delivery from a sum,
 * the smallest order and the lead time. Other zones are shown faintly for reference.
 */
function ZoneForm({ zone, others }: { zone: DeliveryZone | null; others: DeliveryZone[] }) {
  const t = useTranslations("delivery");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const lead = useLeadLabel();
  const editable = can("delivery.manage");
  const [name, setName] = useState<Translated>(zone?.name ?? {});
  const [description, setDescription] = useState<Translated | null>(zone?.description ?? null);
  const [color, setColor] = useState(zone?.color ?? ZONE_COLORS[others.length % ZONE_COLORS.length]);
  const [drawing, setDrawing] = useState<ZoneDrawing>(() => initialDrawing(zone, zone?.color ?? ZONE_COLORS[others.length % ZONE_COLORS.length]));
  const [money, setMoney] = useState({ price: zone?.price ?? 0, free_from: zone?.free_from ?? null, min_order: zone?.min_order ?? null } as { price: number | null; free_from: number | null; min_order: number | null });
  const [leadMinutes, setLeadMinutes] = useState(zone?.lead_minutes ?? 120);
  const [active, setActive] = useState(zone?.is_active ?? true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const units = { km: t("km"), m: t("m") };

  const shown = useMemo(() => ({ ...drawing, color }), [drawing, color]);
  const change = useCallback((next: ZoneDrawing) => setDrawing(next), []);
  const background = useMemo(() => others.map((z) => ({ id: z.id, color: z.color, ring: zoneRing(z.geometry), label: pick(z.name, locale), muted: true })), [others, locale]);

  const save = useMutation({
    mutationFn: () =>
      api<{ data: DeliveryZone }>(zone ? `/delivery/zones/${zone.id}` : "/delivery/zones", {
        method: zone ? "PATCH" : "POST",
        body: JSON.stringify({
          name,
          description,
          color,
          shape: drawing.shape,
          ...(drawing.shape === "circle"
            ? { center_lat: drawing.center?.[1] ?? null, center_lng: drawing.center?.[0] ?? null, radius_m: drawing.radius }
            : { polygon: drawing.points }),
          price: money.price ?? 0,
          free_from: money.free_from,
          min_order: money.min_order,
          lead_minutes: leadMinutes,
          is_active: active,
        }),
      }),
    onSuccess: ({ data }) => {
      toast.success(t("zoneSaved"));
      queryClient.invalidateQueries({ queryKey: ZONES_KEY });
      if (!zone) router.replace(`/delivery/zones/${data.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) {
        setErrors(error.errors);
        toast.error(t("fixErrors"));
      } else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/delivery/zones/${zone!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("zoneDeleted"));
      queryClient.invalidateQueries({ queryKey: ZONES_KEY });
      router.replace("/delivery");
    },
  });

  const shapeError = errors.polygon?.[0] ?? errors.center_lat?.[0] ?? errors.radius_m?.[0];
  const submit = editable && (
    <Button type="submit" disabled={save.isPending}>
      {save.isPending ? tc("saving") : tc("save")}
    </Button>
  );

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setErrors({});
        save.mutate();
      }}
    >
      <PageHeader back={{ href: "/delivery", label: t("title") }} title={zone ? pick(zone.name, locale) : t("newZone")} actions={submit} />

      <div className="grid gap-6 lg:grid-cols-[1fr_26rem]">
        <div className="flex flex-col gap-2 lg:sticky lg:top-20 lg:self-start">
          <ZoneMap zones={background} drawing={editable ? shown : null} onDrawingChange={editable ? change : undefined} className="h-[26rem] lg:h-[calc(100vh-12rem)]" />
          <p className={cn("type-meta", shapeError && "text-destructive")}>{shapeError ?? t(drawing.shape === "circle" ? (drawing.center ? "circleHelp" : "circleStart") : "polygonHelp")}</p>
        </div>

        <fieldset disabled={!editable} className="flex flex-col gap-5">
          <TranslatableField label={t("zoneName")} name="name" value={name} onChange={setName} errors={errors} required maxLength={60} placeholder={t("zoneNamePlaceholder")} />
          <TranslatableField label={t("zoneDescription")} name="description" value={description} onChange={setDescription} errors={errors} maxLength={200} placeholder={t("zoneDescriptionPlaceholder")} />

          <Field>
            <FieldLabel>{t("color")}</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {ZONE_COLORS.map((c) => (
                <button key={c} type="button" aria-label={c} onClick={() => setColor(c)} className={cn("size-7 rounded-full ring-offset-2", color === c && "ring-2 ring-primary")} style={{ backgroundColor: c }} />
              ))}
            </div>
          </Field>

          <Field>
            <FieldLabel>{t("shape")}</FieldLabel>
            <div className="grid grid-cols-2 gap-2">
              {(["circle", "polygon"] as const).map((shape) => {
                const Icon = shape === "circle" ? CircleIcon : PentagonIcon;
                return (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => drawing.shape !== shape && setDrawing(shape === "circle" ? { shape, center: null, radius: 3000, color } : { shape, points: [], color })}
                    className={cn("flex items-center gap-2 rounded-lg border p-2.5 text-sm", drawing.shape === shape && "border-primary bg-primary/5 ring-1 ring-primary")}
                  >
                    <Icon className="size-4" /> {t(`shapes.${shape}`)}
                  </button>
                );
              })}
            </div>
            <FieldDescription>{t("shapeHint")}</FieldDescription>
          </Field>

          {drawing.shape === "circle" ? (
            <Field>
              <FieldLabel htmlFor="radius">
                {t("radius")}: <span className="tabular-nums">{formatDistance(drawing.radius, units)}</span>
              </FieldLabel>
              <div className="flex items-center gap-3">
                <input
                  id="radius"
                  type="range"
                  min={500}
                  max={40000}
                  step={250}
                  value={drawing.radius}
                  onChange={(e) => setDrawing({ ...drawing, radius: Number(e.target.value) })}
                  className="flex-1 accent-primary"
                />
                <Input
                  value={String(drawing.radius / 1000).replace(".", ",")}
                  onChange={(e) => {
                    const km = Number(e.target.value.replace(",", "."));
                    if (Number.isFinite(km) && km > 0) setDrawing({ ...drawing, radius: Math.round(km * 1000) });
                  }}
                  className="w-20 tabular-nums"
                  aria-label={t("radiusKm")}
                />
                <span className="text-sm text-muted-foreground">{t("km")}</span>
              </div>
              {errors.radius_m && <FieldError>{errors.radius_m[0]}</FieldError>}
            </Field>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <span>{t("points", { count: drawing.points.length })}</span>
              <span className="flex gap-1">
                <Button type="button" size="sm" variant="ghost" disabled={!drawing.points.length} onClick={() => setDrawing({ ...drawing, points: drawing.points.slice(0, -1) })}>
                  <Undo2Icon /> {t("undoPoint")}
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={!drawing.points.length} onClick={() => setDrawing({ ...drawing, points: [] })}>
                  <Trash2Icon /> {t("clearPoints")}
                </Button>
              </span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyField label={t("price")} name="price" value={money.price} onChange={(price) => setMoney((m) => ({ ...m, price }))} errors={errors} hint={t("priceHint")} />
            <MoneyField label={t("freeFrom")} name="free_from" value={money.free_from} onChange={(free_from) => setMoney((m) => ({ ...m, free_from }))} errors={errors} placeholder="—" hint={t("freeFromHint")} />
            <MoneyField label={t("minOrder")} name="min_order" value={money.min_order} onChange={(min_order) => setMoney((m) => ({ ...m, min_order }))} errors={errors} placeholder="—" hint={t("minOrderHint")} />
            <SelectField
              label={t("lead")}
              name="lead_minutes"
              value={String(leadMinutes)}
              onChange={(v) => setLeadMinutes(Number(v))}
              options={LEAD_TIMES.map((m) => ({ value: String(m), label: lead(m) }))}
              errors={errors}
              hint={t("leadHint")}
            />
          </div>

          <ToggleList>
            <ToggleRow id="zone_active" icon={active ? EyeIcon : EyeOffIcon} label={t("zoneActive")} description={t("zoneActiveHint")} checked={active} onChange={setActive} />
          </ToggleList>

          <div className="flex items-center justify-end gap-2">
            {zone && editable && (
              <>
                <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                  {tc("delete")}
                </Button>
                <ConfirmDelete
                  open={confirmDelete}
                  onOpenChange={setConfirmDelete}
                  title={t("deleteZoneTitle", { name: pick(zone.name, locale) })}
                  description={t("deleteZoneText")}
                  pending={remove.isPending}
                  onConfirm={() => remove.mutate()}
                />
              </>
            )}
            {submit}
          </div>
        </fieldset>
      </div>
    </form>
  );
}

export type { LngLat };
