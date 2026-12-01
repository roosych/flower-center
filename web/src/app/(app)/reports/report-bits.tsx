"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { date, weekday } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One headline figure of a report. */
export function StatTile({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "muted" }) {
    return (
        <Card className="gap-1 py-4">
            <CardContent className="flex flex-col gap-1 px-4">
                <span className="type-meta">{label}</span>
                <span className={cn("text-2xl font-semibold tabular-nums", tone === "muted" && "text-muted-foreground")}>{value}</span>
                {hint && <span className="type-meta">{hint}</span>}
            </CardContent>
        </Card>
    );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
    return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{children}</div>;
}

/**
 * Bars per day of the period (one series, so no legend: the title names it). Hovering or focusing a bar shows its day
 * and figures in the line above; the first and last day sit under the axis.
 */
export function DayBars<D extends { date: string }>({
    title,
    days,
    value,
    describe,
}: {
    title: React.ReactNode;
    days: D[];
    value: (day: D) => number;
    /** The line shown for a hovered day, after its date. */
    describe: (day: D) => React.ReactNode;
}) {
    const [hover, setHover] = useState<number | null>(null);
    const max = Math.max(...days.map(value), 1);
    const shown = hover !== null ? days[hover] : null;
    const many = days.length > 45;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title">{title}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
                <div className="h-5 text-sm" aria-live="polite">
                    {shown && (
                        <span>
                            <span className="font-medium">{weekday(shown.date)}</span> · {describe(shown)}
                        </span>
                    )}
                </div>
                <div className={cn("flex h-40 items-end border-b", many ? "gap-px" : "gap-0.5")} onMouseLeave={() => setHover(null)}>
                    {days.map((d, i) => (
                        <button
                            key={d.date}
                            type="button"
                            aria-label={`${date(d.date)}`}
                            onMouseEnter={() => setHover(i)}
                            onFocus={() => setHover(i)}
                            onBlur={() => setHover(null)}
                            className="group flex h-full min-w-0 flex-1 items-end focus-visible:outline-none"
                        >
                            <span
                                className={cn(
                                    "w-full bg-primary transition-opacity",
                                    many ? "rounded-t-[2px]" : "rounded-t-[4px]",
                                    hover !== null && hover !== i && "opacity-50",
                                    "group-focus-visible:ring-2 group-focus-visible:ring-ring",
                                )}
                                style={{ height: value(d) > 0 ? `${Math.max((value(d) / max) * 100, 3)}%` : "1px" }}
                            />
                        </button>
                    ))}
                </div>
                <div className="flex items-center justify-between gap-3">
                    <span className="type-meta">{days.length > 0 && date(days[0].date)}</span>
                    <span className="type-meta">{days.length > 1 && date(days[days.length - 1].date)}</span>
                </div>
            </CardContent>
        </Card>
    );
}

/** A breakdown: each row's name, figures and a thin bar of its share of the biggest. */
export function ShareList({
    title,
    rows,
    empty,
}: {
    title: React.ReactNode;
    rows: { key: string; label: React.ReactNode; value: number; text: React.ReactNode; sub?: React.ReactNode }[];
    empty: string;
}) {
    const max = Math.max(...rows.map((r) => r.value), 1);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title">{title}</CardTitle>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <p className="type-meta">{empty}</p>
                ) : (
                    <ul className="flex flex-col gap-3">
                        {rows.map((row) => (
                            <li key={row.key} className="flex flex-col gap-1">
                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                    <span className="min-w-0 truncate">{row.label}</span>
                                    <span className="shrink-0 tabular-nums">
                                        <span className="font-medium">{row.text}</span>
                                        {row.sub && <span className="type-meta ml-2">{row.sub}</span>}
                                    </span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                    <div className="h-full rounded-full bg-primary/70" style={{ width: `${(row.value / max) * 100}%` }} />
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}
