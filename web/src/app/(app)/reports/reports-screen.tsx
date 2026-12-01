"use client";

import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth } from "date-fns";
import { DownloadIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api/client";
import type { MoneyReport, ProductsReport, ReportKey, SalesReport, StockReport } from "@/lib/api/types";
import { MoneyView, ProductsView, SalesView, StockView } from "./report-views";

const TABS: ReportKey[] = ["sales", "products", "stock", "money"];

export function ReportsScreen() {
    return (
        <RequirePermission permission="reports.view">
            <Reports />
        </RequirePermission>
    );
}

/**
 * Reports for a period (this month by default; tab and period kept in the address): sales by delivery day, what sold,
 * where the stock went, the money taken. Each downloads as a spreadsheet in the panel's language.
 */
function Reports() {
    const t = useTranslations("reports");
    const today = new Date();
    const { values, set } = useListParams({ tab: "sales", from: format(startOfMonth(today), "yyyy-MM-dd"), to: format(today, "yyyy-MM-dd"), sort: "" });
    const tab: ReportKey = (TABS as string[]).includes(values.tab) ? (values.tab as ReportKey) : "sales";
    // A cleared period falls back to this month on the server; the address keeps what the person chose.
    const period = new URLSearchParams({ ...(values.from && { from: values.from }), ...(values.to && { to: values.to }) }).toString();
    const { data, isError } = useQuery({
        queryKey: ["reports", tab, period],
        queryFn: async () => (await api<{ data: unknown }>(`/reports/${tab}?${period}`)).data,
        // A new period keeps the figures on screen while it loads; another tab never shows the previous tab's data.
        placeholderData: (previous, query) => (query?.queryKey[1] === tab ? previous : undefined),
    });
    const ready = data !== undefined && !isError;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title={t("title")}
                description={t("description")}
                actions={
                    <>
                        <DateRangeFilter from={values.from} to={values.to} onChange={(range) => set(range)} />
                        <Button variant="outline" nativeButton={false} render={<a href={`/api/v1/admin/reports/${tab}?${period}${period ? "&" : ""}format=csv`} download />}>
                            <DownloadIcon /> {t("download")}
                        </Button>
                    </>
                }
            >
                <Tabs value={tab} onValueChange={(next) => set({ tab: String(next) })}>
                    <TabsList className="max-w-full overflow-x-auto [scrollbar-width:none]">
                        {TABS.map((key) => (
                            <TabsTrigger key={key} value={key}>
                                {t(`tabs.${key}`)}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </PageHeader>
            <p className="type-meta -mt-3">{t(`notes.${tab}`)}</p>

            {isError && <p className="text-sm text-destructive">{t("error")}</p>}
            {!ready && !isError && <PageSkeleton />}
            {ready && <ReportView tab={tab} data={data} />}
        </div>
    );
}

function ReportView({ tab, data }: { tab: ReportKey; data: unknown }) {
    if (tab === "sales") return <SalesView data={data as SalesReport} />;
    if (tab === "products") return <ProductsView data={data as ProductsReport} />;
    if (tab === "stock") return <StockView data={data as StockReport} />;

    return <MoneyView data={data as MoneyReport} />;
}
