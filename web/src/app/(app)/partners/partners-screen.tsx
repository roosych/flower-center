"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { HandshakeIcon, InboxIcon, PercentIcon, PlusIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, SkeletonRows, SortableHead } from "@/components/data-list";
import { FilterSelect } from "@/components/filter-select";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { useSearchBox } from "@/hooks/use-search-box";
import { api, type Paginated } from "@/lib/api/client";
import type { Partner, PartnerStatus } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { PARTNERS_KEY, PARTNER_TONE, PARTNER_TYPES } from "./use-partners";

const DEFAULTS = { search: "", status: "all", type: "all", debt: "all" };
const TABS = ["all", "pending", "active", "blocked"] as const;

export function PartnersScreen() {
    return (
        <RequirePermission permission="partners.view">
            <Partners />
        </RequirePermission>
    );
}

/** Wholesale clients and their applications, by status; a click opens one. */
function Partners() {
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const { values, set, page, setPage } = useListParams({ ...DEFAULTS, sort: "" });
    const [search, setSearch] = useSearchBox(values.search, (value) => set({ search: value }));
    const query = listQuery({ search: values.search, status: values.status, type: values.type, debt: values.debt }, { sort: values.sort, page });
    const { data, isLoading } = useQuery({
        queryKey: [...PARTNERS_KEY, "list", query],
        queryFn: () => api<Paginated<Partner> & { meta: { counts: Record<PartnerStatus, number> } }>(`/partners?${query}`),
        placeholderData: keepPreviousData,
    });
    const counts = data?.meta.counts;
    const filtered = values.search !== "" || values.type !== "all" || values.debt !== "all";
    const columns = 6;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title={t("title")}
                description={t("description")}
                actions={
                    <>
                        <Button variant="outline" nativeButton={false} render={<Link href="/partners/price-groups" />}>
                            <PercentIcon /> {t("priceGroups")}
                        </Button>
                        {can("partners.manage") && (
                            <Button nativeButton={false} render={<Link href="/partners/new" />}>
                                <PlusIcon /> {t("add")}
                            </Button>
                        )}
                    </>
                }
            >
                <Tabs value={values.status} onValueChange={(next) => set({ status: String(next) })}>
                    <TabsList>
                        {TABS.map((tab) => (
                            <TabsTrigger key={tab} value={tab}>
                                {t(`tabs.${tab}`)}
                                {tab !== "all" && counts && counts[tab] > 0 && <span className="text-muted-foreground tabular-nums">{counts[tab]}</span>}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </PageHeader>

            {counts && counts.pending > 0 && values.status !== "pending" && (
                <Alert variant="warning">
                    <InboxIcon />
                    <AlertTitle>{t("pendingAlert", { count: counts.pending })}</AlertTitle>
                    <AlertDescription>{t("pendingAlertText")}</AlertDescription>
                    <AlertAction>
                        <Button size="sm" variant="outline" onClick={() => set({ status: "pending" })}>
                            {t("showPending")}
                        </Button>
                    </AlertAction>
                </Alert>
            )}

            <div className="flex flex-col gap-3">
                <ListToolbar search={search} onSearch={setSearch} placeholder={t("searchPlaceholder")} count={data && t("count", { count: data.meta.total })}>
                    <FilterSelect
                        label={t("type")}
                        value={values.type}
                        onChange={(type) => set({ type })}
                        options={[{ value: "all", label: t("anyType") }, ...PARTNER_TYPES.map((k) => ({ value: k, label: t(`types.${k}`) }))]}
                    />
                    <FilterSelect
                        label={t("debt")}
                        value={values.debt}
                        onChange={(debt) => set({ debt })}
                        options={[
                            { value: "all", label: t("anyDebt") },
                            { value: "owed", label: t("debts.owed") },
                            { value: "overdue", label: t("debts.overdue") },
                        ]}
                    />
                    {filtered && (
                        <Button variant="ghost" onClick={() => set({ search: "", type: "all", debt: "all" })}>
                            {tc("resetFilters")}
                        </Button>
                    )}
                </ListToolbar>

                <ListFrame>
                    <ListTable>
                        <TableHeader>
                            <tr>
                                <TableHead>{t("name")}</TableHead>
                                <TableHead className="w-44">{t("type")}</TableHead>
                                <TableHead className="w-56">{t("owner")}</TableHead>
                                <TableHead className="w-40">{t("manager")}</TableHead>
                                <TableHead className="w-36">{t("status")}</TableHead>
                                <SortableHead field="owed" sort={values.sort} onSort={(sort) => set({ sort })} className="w-32 text-right">
                                    {t("owed")}
                                </SortableHead>
                            </tr>
                        </TableHeader>
                        <TableBody>
                            {isLoading && <SkeletonRows columns={columns} />}
                            {data?.data.map((partner) => (
                                <ClickableRow key={partner.id} onOpen={() => router.push(`/partners/${partner.id}`)}>
                                    <TableCell>
                                        <span className="flex flex-col">
                                            <span className="font-medium">{partner.name}</span>
                                            {partner.voen && <span className="type-meta tabular-nums">VÖEN {partner.voen}</span>}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <span className="flex flex-col">
                                            <span className="text-sm">{t(`types.${partner.type}`)}</span>
                                            {partner.price_group && (
                                                <span className="type-meta">
                                                    {partner.price_group.name} · −{partner.price_group.discount_percent}%
                                                </span>
                                            )}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        {partner.owner && (
                                            <span className="flex flex-col">
                                                <span className="text-sm">{partner.owner.name}</span>
                                                <span className="type-meta tabular-nums">{formatPhone(partner.owner.phone)}</span>
                                            </span>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-sm text-muted-foreground">{partner.manager?.name ?? "—"}</TableCell>
                                    <TableCell>
                                        <Badge variant={PARTNER_TONE[partner.status]}>{t(`statuses.${partner.status}`)}</Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <span className="flex flex-col items-end">
                                            <span className="text-sm font-medium tabular-nums">{partner.balance?.owed ? formatMoney(partner.balance.owed) : "—"}</span>
                                            {!!partner.balance?.overdue && (
                                                <span className="text-xs font-medium text-destructive tabular-nums">{t("overdueSum", { sum: formatMoney(partner.balance.overdue) })}</span>
                                            )}
                                        </span>
                                    </TableCell>
                                </ClickableRow>
                            ))}
                            {data && data.data.length === 0 && (
                                <EmptyRow
                                    columns={columns}
                                    icon={filtered ? SearchXIcon : HandshakeIcon}
                                    title={filtered ? tc("noMatch") : t("empty")}
                                    description={filtered ? tc("noMatchText") : t("emptyText")}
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
