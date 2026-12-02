"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { HistoryIcon, SearchXIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, PersonAvatar, SkeletonRows, SortableHead } from "@/components/data-list";
import { DateRangeFilter } from "@/components/date-range-filter";
import { FilterSelect } from "@/components/filter-select";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCan } from "@/hooks/use-can";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { api, type Paginated } from "@/lib/api/client";
import type { Activity, User } from "@/lib/api/types";
import { usePermissionGroups } from "../roles/role-dialog";
import { dateTime } from "@/lib/format";

export function ActivityScreen() {
  return (
    <RequirePermission permission="activity.view">
      <ActivityLog />
    </RequirePermission>
  );
}

/** Kinds of records the log knows by name (the API's morph map); others show as they are. */
const SUBJECTS = ["user", "role", "setting", "category", "tag", "attribute", "product", "packaging", "delivery_zone", "delivery_slot", "payment_method", "order"] as const;
const EVENTS = ["created", "updated", "deleted", "restored", "invited", "invite_link", "joined", "password_reset"] as const;
const EVENT_TONE = { created: "success", updated: "info", deleted: "danger", restored: "warning" } as const;

// By id, not time: entries written in the same second keep the order they happened in.
const DEFAULTS = { causer: "all", subject: "all", event: "all", from: "", to: "", sort: "-id" };

/** Who changed what and when, with the values before and after. */
function ActivityLog() {
  const t = useTranslations("activity");
  const tc = useTranslations("common");
  const can = useCan();
  const { values, page, set, setPage, reset, filtered } = useListParams(DEFAULTS);

  const people = useQuery({
    queryKey: ["users", "options"],
    queryFn: async () => (await api<Paginated<User>>("/users?per_page=100&sort=name&filter[trashed]=with")).data,
    enabled: can("users.view"),
    staleTime: 60_000,
  });

  const query = listQuery(
    { causer_id: values.causer, subject_type: values.subject, event: values.event, from: values.from, to: values.to },
    { sort: values.sort, page },
  );
  const { data, isLoading } = useQuery({
    queryKey: ["activity", query],
    queryFn: () => api<Paginated<Activity>>(`/activity?${query}`),
    placeholderData: keepPreviousData,
  });

  const columns = 4;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />

      <div className="flex flex-col gap-3">
        <ListToolbar count={data && t("count", { count: data.meta.total })}>
          {people.data && (
            <FilterSelect
              label={t("who")}
              value={values.causer}
              onChange={(causer) => set({ causer })}
              className="w-52"
              options={[{ value: "all", label: t("anyone") }, ...people.data.map((person) => ({ value: String(person.id), label: person.name }))]}
            />
          )}
          <FilterSelect
            label={t("subject")}
            value={values.subject}
            onChange={(subject) => set({ subject })}
            options={[{ value: "all", label: t("anySubject") }, ...SUBJECTS.map((subject) => ({ value: subject, label: t(`subjects.${subject}`) }))]}
          />
          <FilterSelect
            label={t("event")}
            value={values.event}
            onChange={(event) => set({ event })}
            options={[{ value: "all", label: t("anyEvent") }, ...EVENTS.map((event) => ({ value: event, label: t(`events.${event}`) }))]}
          />
          <DateRangeFilter from={values.from} to={values.to} onChange={(range) => set(range)} />
          {filtered && (
            <Button variant="ghost" onClick={reset}>
              {tc("resetFilters")}
            </Button>
          )}
        </ListToolbar>

        <ListFrame>
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <SortableHead field="id" sort={values.sort} onSort={(sort) => set({ sort })} className="w-44">
                  {t("when")}
                </SortableHead>
                <TableHead className="w-52">{t("who")}</TableHead>
                <TableHead className="w-64">{t("what")}</TableHead>
                <TableHead>{t("changes")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <SkeletonRows columns={columns} />}
              {data?.data.map((entry) => (
                <TableRow key={entry.id} className="align-top">
                  <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(entry.created_at)}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <PersonAvatar name={entry.causer?.name ?? "⚙"} className="size-6" />
                      <span className={entry.causer ? "font-medium" : "text-muted-foreground"}>{entry.causer?.name ?? t("system")}</span>
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <span className="flex flex-col gap-1">
                      <span>
                        <Badge variant={EVENT_TONE[entry.event as keyof typeof EVENT_TONE] ?? "neutral"} className="mr-2">
                          {(EVENTS as readonly string[]).includes(entry.event ?? "") ? t(`events.${entry.event as (typeof EVENTS)[number]}`) : entry.event}
                        </Badge>
                        {(SUBJECTS as readonly string[]).includes(entry.subject_type ?? "") ? t(`subjects.${entry.subject_type as (typeof SUBJECTS)[number]}`) : entry.subject_type}
                      </span>
                      {entry.subject_name && <span className="font-medium">{entry.subject_name}</span>}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <Changes entry={entry} />
                  </TableCell>
                </TableRow>
              ))}
              {data && data.data.length === 0 && (
                <EmptyRow
                  columns={columns}
                  icon={filtered ? SearchXIcon : HistoryIcon}
                  title={filtered ? tc("noMatch") : t("empty")}
                  description={filtered ? tc("noMatchText") : undefined}
                />
              )}
            </TableBody>
          </ListTable>
          {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("noun")} />}
        </ListFrame>
      </div>
    </div>
  );
}

/** Field labels the log knows; an unknown field shows its own name. */
const FIELDS = [
  "name", "email", "phone", "locale", "is_active", "is_super_admin", "description", "roles", "permissions",
  "slug", "icon", "parent_id", "show_on_home", "seo_text", "code", "type", "unit", "is_filterable", "is_visible", "values", "sku", "category_id", "price", "sale_percent", "sale_starts_on", "sale_ends_on", "is_new", "is_bestseller", "photos", "shape", "center_lat", "center_lng", "radius_m", "free_from", "min_order", "lead_minutes", "starts_at", "ends_at", "weekdays", "capacity", "gateway", "cancel_reason", "customer_name", "customer_phone", "recipient_name", "recipient_phone", "delivery_date", "slot_from", "address", "card_text", "staff_note", "notify", "total", "payment_status", "florist_id", "courier_id", "payment_received", "status",
  // Settings, logged as "group.field".
  "shop.name", "shop.phone", "shop.whatsapp", "shop.email", "shop.instagram", "shop.address", "shop.working_hours", "shop.legal_name", "shop.voen", "shop.bank",
  "seo.title_template", "seo.home_title", "seo.home_description",
  "marketing.announcement_enabled", "marketing.announcement_text", "marketing.announcement_link", "marketing.announcement_tone", "marketing.announcement_color", "marketing.promises",
] as const;
/** next-intl reads dots as nesting: "shop.phone" is looked up as "shop_phone". */
const fieldKey = (field: string) => `fields.${field.replace(".", "_")}` as "fields.name";

/** "Имя: Айсель → Айсель Р.", one line per field that changed. */
function Changes({ entry }: { entry: Activity }) {
  const t = useTranslations("activity");
  const groups = usePermissionGroups();
  const labels = new Map(groups.data?.flatMap((group) => group.permissions.map((p) => [p.name as string, p.label])) ?? []);
  const after = entry.changes?.attributes ?? {};
  const before = entry.changes?.old ?? {};
  const fields = [...new Set([...Object.keys(after), ...Object.keys(before)])];
  if (fields.length === 0) return <span className="type-meta">—</span>;

  const show = (value: unknown) => {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "boolean") return value ? t("yes") : t("no");
    if (Array.isArray(value)) return value.length ? value.map((item) => labels.get(String(item)) ?? String(item)).join(", ") : "—";
    // A text in both languages: "AZ: Güllər · RU: Розы".
    if (typeof value === "object") return Object.entries(value).map(([code, text]) => `${code.toUpperCase()}: ${text}`).join(" · ") || "—";

    return String(value);
  };
  const created = entry.event === "created";

  return (
    <ul className="flex flex-col gap-0.5 text-sm">
      {fields.map((field) => (
        <li key={field} className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-muted-foreground">{(FIELDS as readonly string[]).includes(field) ? t(fieldKey(field)) : field}:</span>
          {!created && field in before && (
            <>
              <span className="text-muted-foreground line-through decoration-muted-foreground/40">{show(before[field])}</span>
              <span aria-hidden className="text-muted-foreground">→</span>
            </>
          )}
          <span>{show(field in after ? after[field] : null)}</span>
        </li>
      ))}
    </ul>
  );
}
