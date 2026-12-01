"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckIcon, ChevronsUpDownIcon, SearchIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api/client";
import type { FlowerColor } from "@/lib/api/types";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

export const FLOWER_COLORS_KEY = ["flower-colors"] as const;

/** The shop's colours of flowers, in their order. */
export function useFlowerColors() {
  return useQuery({
    queryKey: FLOWER_COLORS_KEY,
    queryFn: async () => (await api<{ data: FlowerColor[] }>("/flower-colors")).data,
    staleTime: 60_000,
  });
}

const MIX = "conic-gradient(#C8102E, #F6C915, #4C8C3A, #1F4FA3, #B9A3E3, #F28DB2, #C8102E)";

/** A round swatch; a colour without one hex (a mix) is drawn as several. */
export function ColorSwatch({ hex, className }: { hex: string | null | undefined; className?: string }) {
  return <span className={cn("inline-block size-4 shrink-0 rounded-full border", className)} style={{ background: hex ?? MIX }} />;
}

/** Picks one of the shop's colours by a search in both languages; hidden ones are offered only when already chosen. */
export function FlowerColorPicker({
  value,
  onChange,
  colors,
  taken = [],
  invalid,
  className,
}: {
  value: number | null;
  onChange: (id: number) => void;
  colors: FlowerColor[];
  /** Chosen in other rows: shown, but not offered again. */
  taken?: number[];
  invalid?: boolean;
  className?: string;
}) {
  const t = useTranslations("productForm");
  const locale = useLocale() as ContentLocale;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const current = colors.find((c) => c.id === value);
  const needle = text.trim().toLocaleLowerCase();
  const found = colors.filter((c) => (c.is_active || c.id === value) && (!needle || [c.name.az, c.name.ru, c.code].some((s) => s?.toLocaleLowerCase().includes(needle))));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" variant="outline" aria-invalid={invalid || undefined} className={cn("w-full justify-between font-normal", className)} />}>
        <span className="flex min-w-0 items-center gap-2">
          {current && <ColorSwatch hex={current.hex} />}
          <span className={cn("truncate", !current && "text-muted-foreground")}>{current ? pick(current.name, locale) : t("colorPick")}</span>
          {current && !current.is_active && <span className="type-meta">· {t("colorHiddenMark")}</span>}
        </span>
        <ChevronsUpDownIcon className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <div className="flex items-center gap-2 border-b px-3">
          <SearchIcon className="size-4 text-muted-foreground" />
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t("colorSearch")} className="h-10 flex-1 bg-transparent text-sm outline-none" />
        </div>
        <div className="max-h-72 overflow-y-auto p-1">
          {found.length === 0 && <p className="type-meta p-4 text-center">{t("colorNone")}</p>}
          {found.map((color) => {
            const used = color.id !== value && taken.includes(color.id);
            return (
              <button
                key={color.id}
                type="button"
                disabled={used}
                onClick={() => {
                  onChange(color.id);
                  setOpen(false);
                  setText("");
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
              >
                <ColorSwatch hex={color.hex} />
                <span className="min-w-0 flex-1 truncate">{pick(color.name, locale)}</span>
                <span className="type-meta truncate">{color.name[locale === "az" ? "ru" : "az"]}</span>
                <CheckIcon className={cn("size-4", color.id === value ? "opacity-100" : "opacity-0")} />
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
