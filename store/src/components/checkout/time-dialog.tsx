"use client";

import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { deliveryDays, deliverySlots } from "@/lib/checkout";
import { cn } from "@/lib/cn";
import { EdgeArrow } from "../edge-arrow";
import type { DeliveryDay, DeliverySlot } from "@/lib/types";
import { Money } from "../price";
import { Skeleton } from "../skeletons";

export type ChosenTime = { date: string; slot: DeliverySlot };

/** Today in the shop (Baku), as the API counts days: "2026-11-27". */
export function shopToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(new Date());
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);

  return d.toISOString().slice(0, 10);
}

/** "Сегодня", "Завтра", or "сб, 29.11". */
export function useDayLabel() {
  const t = useTranslations("checkout");
  const weekdays = t("weekdays").split(",");

  return (date: string) => {
    const today = shopToday();
    if (date === today) return t("today");
    if (date === addDays(today, 1)) return t("tomorrow");
    const d = new Date(`${date}T12:00:00Z`);

    return `${weekdays[(d.getUTCDay() + 6) % 7]}, ${date.slice(8, 10)}.${date.slice(5, 7)}`;
  };
}

/**
 * The first window still open from today, for the checkout to start with (as the sample site does): the customer
 * changes it if it does not suit. Null when nothing is open in the next two weeks.
 */
export async function firstOpenTime(locale: string, zone: number | null): Promise<ChosenTime | null> {
  const days = await deliveryDays(locale, zone);
  if (!days.ok) return null;
  for (const day of days.data.filter((d) => d.available).slice(0, 3)) {
    const slots = await deliverySlots(locale, day.date, zone);
    const slot = slots.ok ? slots.data.slots.find((s) => s.available) : undefined;
    if (slot) return { date: day.date, slot };
  }

  return null;
}

/** The days as pills on top, the day's windows below; a closed window shows why. Picking one closes the window. */
export function TimeDialog({
  open,
  onOpenChange,
  zone,
  pickup,
  value,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zone: number | null;
  pickup: boolean;
  value: ChosenTime | null;
  onChange: (value: ChosenTime) => void;
}) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const dayLabel = useDayLabel();
  const [days, setDays] = useState<DeliveryDay[] | null>(null);
  const [date, setDate] = useState<string | null>(value?.date ?? null);
  const [slots, setSlots] = useState<{ date: string; list: DeliverySlot[] } | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    deliveryDays(locale, zone).then((result) => {
      if (!live || !result.ok) return;
      setDays(result.data);
      setDate((current) => current ?? result.data.find((d) => d.available)?.date ?? result.data[0]?.date ?? null);
    });

    return () => {
      live = false;
    };
  }, [open, zone, locale]);

  useEffect(() => {
    if (!open || !date) return;
    let live = true;
    deliverySlots(locale, date, zone).then((result) => {
      if (live && result.ok) setSlots({ date, list: result.data.slots });
    });

    return () => {
      live = false;
    };
  }, [open, date, zone, locale]);

  const current = slots?.date === date ? slots.list : null;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex overflow-y-auto overscroll-contain px-3 py-6 sm:px-8 sm:py-10">
          <Dialog.Popup className="relative m-auto flex w-full max-w-xl flex-col gap-5 rounded-[2rem] bg-surface p-6 outline-none transition-[opacity,translate,scale] duration-200 data-[ending-style]:translate-y-4 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:translate-y-4 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 sm:p-8">
            <Dialog.Title className="font-display text-2xl font-bold">{pickup ? t("timeTitlePickup") : t("timeTitle")}</Dialog.Title>
            <Dialog.Close aria-label={t("done")} className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-chip hover:bg-chip-hover">
              <XIcon className="size-5" />
            </Dialog.Close>

            <DayStrip ready={days !== null} chosen={date}>
              {days === null
                ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 w-24 shrink-0 rounded-full" />)
                : days.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      data-date={day.date}
                      onClick={() => setDate(day.date)}
                      className={cn(
                        "h-11 shrink-0 rounded-full px-4 text-sm font-bold whitespace-nowrap transition-colors",
                        day.date === date ? "bg-ink text-surface" : "bg-chip hover:bg-chip-hover",
                        !day.available && day.date !== date && "text-muted",
                      )}
                    >
                      {dayLabel(day.date)}
                    </button>
                  ))}
            </DayStrip>

            <div className="grid min-h-28 grid-cols-2 gap-2 sm:grid-cols-3">
              {current === null ? (
                Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)
              ) : current.length === 0 ? (
                <p className="col-span-full py-6 text-center text-muted">
                  {days?.find((d) => d.date === date)?.closed ? t("dayClosed") : t("noSlots")}
                </p>
              ) : (
                current.map((slot) => {
                  const chosen = value?.date === date && value.slot.id === slot.id;

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => {
                        onChange({ date: date!, slot });
                        onOpenChange(false);
                      }}
                      className={cn(
                        "flex h-16 flex-col items-center justify-center rounded-2xl text-center transition-colors",
                        chosen ? "bg-ink text-surface" : "bg-chip hover:bg-chip-hover",
                        !slot.available && "cursor-not-allowed bg-chip/50 text-muted hover:bg-chip/50",
                      )}
                    >
                      <span className="font-bold tabular-nums">
                        {slot.from}–{slot.to}
                      </span>
                      <span className={cn("text-xs", chosen ? "text-surface/80" : "text-muted")}>
                        {!slot.available ? (
                          t.has(`slotWhy.${slot.reason}`) ? t(`slotWhy.${slot.reason}`) : ""
                        ) : slot.price > 0 ? (
                          <>
                            +<Money value={slot.price} />
                          </>
                        ) : null}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * The days in one row that scrolls sideways: arrows on the edges where there is more, the mouse wheel scrolls it
 * too (a desktop mouse has no sideways scroll, and the scrollbar is hidden), and the chosen day is kept in view.
 */
function DayStrip({ ready, chosen, children }: { ready: boolean; chosen: string | null; children: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () => setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    const wheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || el.scrollWidth <= el.clientWidth) return;
      event.preventDefault();
      el.scrollBy({ left: event.deltaY });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    el.addEventListener("wheel", wheel, { passive: false });
    const observer = new ResizeObserver(update);
    observer.observe(el);

    return () => {
      el.removeEventListener("scroll", update);
      el.removeEventListener("wheel", wheel);
      observer.disconnect();
    };
  }, [ready]);

  useEffect(() => {
    if (!ready || !chosen) return;
    row.current?.querySelector<HTMLElement>(`[data-date="${chosen}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [ready, chosen]);

  const scroll = (direction: 1 | -1) => row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.7, behavior: "smooth" });

  // As the thumbnails under a product's photo: round arrows over the row's edges, the edge fading into the window's
  // white; at the end of the row its arrow goes away. Without anything to scroll, no arrows at all.
  return (
    <div className="relative">
      <div ref={row} className="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none]">
        {children}
      </div>
      {!edges.start && <EdgeArrow side="left" onClick={() => scroll(-1)} />}
      {!edges.end && <EdgeArrow side="right" onClick={() => scroll(1)} />}
    </div>
  );
}
