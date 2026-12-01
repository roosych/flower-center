"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarOffIcon, ClockIcon, MapIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ZoneMap } from "@/components/zone-map";
import { zoneRing } from "@/components/zone-map";
import { useCan } from "@/hooks/use-can";
import { useListParams } from "@/hooks/use-list-params";
import { ApiError, api } from "@/lib/api/client";
import type { DeliveryZone } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { ClosuresTab } from "./closures-tab";
import { SlotsTab } from "./slots-tab";
import { ZONES_KEY, useZones } from "./use-delivery";

export function DeliveryScreen() {
  return (
    <RequirePermission permission="delivery.view">
      <Delivery />
    </RequirePermission>
  );
}

const TABS = ["zones", "slots", "closures"] as const;
const TAB_ICONS = { zones: MapIcon, slots: ClockIcon, closures: CalendarOffIcon };

/** Where and when the shop delivers: zones on the map, time windows, days off. */
function Delivery() {
  const t = useTranslations("delivery");
  const { values, set } = useListParams({ tab: "zones", sort: "" });
  const tab = (TABS as readonly string[]).includes(values.tab) ? (values.tab as (typeof TABS)[number]) : "zones";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")}>
        <Tabs value={tab} onValueChange={(next) => set({ tab: String(next) })}>
          <TabsList>
            {TABS.map((key) => {
              const Icon = TAB_ICONS[key];
              return (
                <TabsTrigger key={key} value={key}>
                  <Icon /> {t(`tabs.${key}`)}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </PageHeader>
      {tab === "zones" && <ZonesTab />}
      {tab === "slots" && <SlotsTab />}
      {tab === "closures" && <ClosuresTab />}
    </div>
  );
}

/** "2 ч", "30 мин", "1 д". */
export function useLeadLabel() {
  const t = useTranslations("delivery");
  return (minutes: number) =>
    minutes === 0 ? t("leadNone") : minutes % 1440 === 0 ? t("days", { count: minutes / 1440 }) : minutes % 60 === 0 ? t("hours", { count: minutes / 60 }) : minutes > 60 ? t("hoursMinutes", { h: Math.floor(minutes / 60), m: minutes % 60 }) : t("minutes", { count: minutes });
}

function ZonesTab() {
  const t = useTranslations("delivery");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const lead = useLeadLabel();
  const { data } = useZones();
  const [deleting, setDeleting] = useState<DeliveryZone | null>(null);
  const editable = can("delivery.manage");
  const mapZones = useMemo(() => (data ?? []).map((z) => ({ id: z.id, color: z.color, ring: zoneRing(z.geometry), label: pick(z.name, locale), muted: !z.is_active })), [data, locale]);

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api("/delivery/zones/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: ZONES_KEY });
    },
  });

  if (!data) return <PageSkeleton />;
  const add = editable && (
    <Button nativeButton={false} render={<Link href="/delivery/zones/new" />}>
      <PlusIcon /> {t("addZone")}
    </Button>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
      <ZoneMap zones={mapZones} onZoneClick={(id) => router.push(`/delivery/zones/${id}`)} className="h-[28rem] lg:h-[36rem]" />
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="type-meta">{t("zonesHint")}</p>
          {add}
        </div>
        <ListFrame>
          {data.length === 0 ? (
            <ListEmpty icon={MapIcon} title={t("noZones")} description={t("noZonesText")} />
          ) : (
            <SortableList
              ids={data.map((z) => z.id)}
              sortable={editable}
              onMove={(order) => {
                const ids = order.map(Number);
                queryClient.setQueryData<DeliveryZone[]>(ZONES_KEY, ids.map((id) => data.find((z) => z.id === id)!));
                reorder.mutate(ids);
              }}
            >
              {data.map((zone) => (
                <SortableRow key={zone.id} id={zone.id} sortable={editable}>
                  {(handle) => (
                    <div className="flex items-center gap-2 px-2 py-2.5">
                      {handle}
                      <button type="button" onClick={() => router.push(`/delivery/zones/${zone.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: zone.color }} />
                        <span className="flex min-w-0 flex-col">
                          <span className={zone.is_active ? "truncate font-medium" : "truncate font-medium text-muted-foreground"}>{pick(zone.name, locale)}</span>
                          <span className="type-meta truncate">
                            {zone.price ? formatMoney(zone.price) : t("free")}
                            {zone.free_from ? ` · ${t("freeFromShort", { sum: formatMoney(zone.free_from) })}` : ""} · {lead(zone.lead_minutes)}
                          </span>
                        </span>
                      </button>
                      {!zone.is_active && <Badge variant="neutral">{t("off")}</Badge>}
                      <RowActions
                        actions={[
                          { label: tc("edit"), icon: PencilIcon, onSelect: () => router.push(`/delivery/zones/${zone.id}`) },
                          ...(editable ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(zone), destructive: true }] : []),
                        ]}
                      />
                    </div>
                  )}
                </SortableRow>
              ))}
            </SortableList>
          )}
        </ListFrame>
        {data.length > 1 && <p className="type-meta">{t("overlapHint")}</p>}
      </div>
      <DeleteDialog
        target={deleting && `/delivery/zones/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteZoneTitle", { name: deleting ? pick(deleting.name, locale) : "" })}
        description={t("deleteZoneText")}
        invalidate={[[...ZONES_KEY]]}
        success={t("zoneDeleted")}
      />
    </div>
  );
}
