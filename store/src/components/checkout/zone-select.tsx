"use client";

import { Select } from "@base-ui/react/select";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { DeliveryZone } from "@/lib/types";
import { Money } from "../price";

/**
 * The delivery area, in the shop's own look instead of the browser's list: each area with what delivery costs there
 * and from what sum it is free, so the customer sees the difference before choosing.
 */
export function ZoneSelect({
  id,
  zones,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  zones: DeliveryZone[];
  value: number | null;
  onChange: (value: number | null) => void;
  invalid?: boolean;
}) {
  const t = useTranslations("checkout");
  const items = zones.map((z) => ({ value: z.id, label: z.name }));

  return (
    <Select.Root items={items} value={value} onValueChange={(next) => onChange(next ?? null)}>
      <Select.Trigger
        id={id}
        aria-invalid={invalid || undefined}
        className="group flex w-full cursor-pointer items-center gap-2 text-left text-base outline-none"
      >
        <Select.Value placeholder={t("chooseZone")} className="flex-1 truncate data-[placeholder]:text-muted/70" />
        <Select.Icon className="text-muted transition-transform group-data-[popup-open]:rotate-180">
          <ChevronDownIcon className="size-4" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} side="bottom" align="start" sideOffset={8} className="z-40 outline-none">
          <Select.Popup className="max-h-[min(var(--available-height),24rem)] w-[max(var(--anchor-width),18rem)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-3xl bg-surface p-2 shadow-[0_12px_40px_rgb(0_0_0/0.18)] outline-none transition-[opacity,translate] duration-150 data-[ending-style]:-translate-y-1 data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-1 data-[starting-style]:opacity-0">
            <Select.List>
              {zones.map((zone) => (
                <Select.Item
                  key={zone.id}
                  value={zone.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 outline-none select-none",
                    "data-[highlighted]:bg-chip data-[selected]:font-bold",
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Select.ItemText className="truncate">{zone.name}</Select.ItemText>
                    {zone.free_from !== null && zone.price > 0 && (
                      <span className="text-xs font-normal text-olive">{t.rich("zoneFree", { sum: () => <Money value={zone.free_from!} /> })}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums">
                    {zone.price === 0 ? <span className="text-accent">{t("free")}</span> : <Money value={zone.price} />}
                  </span>
                  <span className="flex size-4 shrink-0 items-center">
                    <Select.ItemIndicator>
                      <CheckIcon className="size-4" />
                    </Select.ItemIndicator>
                  </span>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
