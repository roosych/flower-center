"use client";

import { endOfMonth, format, parse, startOfMonth, subDays, subMonths } from "date-fns";
import { CalendarRangeIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DATE_FORMAT } from "@/lib/format";
import { cn } from "@/lib/utils";

const ISO = "yyyy-MM-dd";
const iso = (date: Date) => format(date, ISO);
const fromIso = (value: string) => parse(value, ISO, new Date());

type PresetKey = "today" | "yesterday" | "last7" | "last30" | "thisMonth" | "lastMonth";

const PRESETS: Record<PresetKey, () => [Date, Date]> = {
  today: () => [new Date(), new Date()],
  yesterday: () => [subDays(new Date(), 1), subDays(new Date(), 1)],
  last7: () => [subDays(new Date(), 6), new Date()],
  last30: () => [subDays(new Date(), 29), new Date()],
  thisMonth: () => [startOfMonth(new Date()), new Date()],
  lastMonth: () => [startOfMonth(subMonths(new Date(), 1)), endOfMonth(subMonths(new Date(), 1))],
};

/**
 * A period filter for lists and reports: presets on the left, two months to pick any range on the right.
 * `from`/`to` are ISO days ("2026-11-01"), both included; "" when not set.
 */
export function DateRangeFilter({
  from,
  to,
  onChange,
  className,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  className?: string;
}) {
  const t = useTranslations("dateRange");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const selected: DateRange | undefined = draft ?? (from ? { from: fromIso(from), to: to ? fromIso(to) : undefined } : undefined);
  const active = (Object.keys(PRESETS) as PresetKey[]).find((key) => {
    const [a, b] = PRESETS[key]();
    return iso(a) === from && iso(b) === to;
  });

  const apply = (start: Date | null, end: Date | null) => {
    onChange({ from: start ? iso(start) : "", to: end ? iso(end) : "" });
    setDraft(undefined);
    setOpen(false);
  };

  /** The first click starts the range, the second closes it (the same day twice is that one day). */
  const pickDay = (_: DateRange | undefined, day: Date) => {
    if (!draft?.from) {
      setDraft({ from: day, to: undefined });
      return;
    }
    const [start, end] = day < draft.from ? [day, draft.from] : [draft.from, day];
    apply(start, end);
  };

  const label = active
    ? t(active)
    : from && to
      ? from === to
        ? format(fromIso(from), DATE_FORMAT)
        : `${format(fromIso(from), DATE_FORMAT)} – ${format(fromIso(to), DATE_FORMAT)}`
      : from
        ? t("since", { date: format(fromIso(from), DATE_FORMAT) })
        : to
          ? t("until", { date: format(fromIso(to), DATE_FORMAT) })
          : t("anyDate");

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setDraft(undefined);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className={cn("bg-card font-normal tabular-nums data-[empty=true]:text-muted-foreground", className)}
            data-empty={!from && !to}
          />
        }
      >
        <CalendarRangeIcon data-icon="inline-start" />
        {label}
        <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto flex-row gap-0 p-0">
        <div className="flex w-40 flex-col gap-0.5 border-r p-2">
          {(Object.keys(PRESETS) as PresetKey[]).map((key) => (
            <Button key={key} size="sm" variant={active === key ? "secondary" : "ghost"} className="justify-start" onClick={() => apply(...PRESETS[key]())}>
              {t(key)}
            </Button>
          ))}
          {(from || to) && (
            <Button size="sm" variant="ghost" className="mt-auto justify-start" onClick={() => apply(null, null)}>
              <XIcon data-icon="inline-start" />
              {t("anyDate")}
            </Button>
          )}
        </div>
        <div className="flex flex-col">
          <Calendar
            mode="range"
            selected={selected}
            onSelect={pickDay}
            defaultMonth={subMonths(selected?.to ?? selected?.from ?? new Date(), 1)}
            numberOfMonths={2}
            className="p-2"
          />
          <p className="type-meta border-t px-3 py-2">{draft?.from ? t("pickEnd") : t("pickStart")}</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
