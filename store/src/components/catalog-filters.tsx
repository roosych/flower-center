"use client";

import { Dialog } from "@base-ui/react/dialog";
import { CheckIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { type Filters, filtersHref } from "@/lib/filters";
import type { PaletteColor } from "@/lib/types";
import { ManatSign } from "./price";

/**
 * Filters in a panel on the right, as on the sample site: price, with a discount, colour; choices wait for "Show".
 * The sort is not here: it is always in sight on the list itself (owner's choice 2026-11-26).
 */
export function CatalogFilters({ path, current, palette, active }: { path: string; current: Filters; palette: PaletteColor[]; active: number }) {
  const t = useTranslations("catalog");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(current);

  const openWith = (next: boolean) => {
    if (next) setDraft(current);
    setOpen(next);
  };
  const apply = (f: Filters) => {
    setOpen(false);
    router.push(filtersHref(path, f), { scroll: false });
  };
  const money = (v: string) => v.replace(/\D/g, "").slice(0, 6);

  return (
    <Dialog.Root open={open} onOpenChange={openWith}>
      <Dialog.Trigger className="flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-bold hover:bg-chip-hover">
        <SlidersHorizontalIcon className="size-4" />
        {t("filters")}
        {active > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-accent text-xs text-white">{active}</span>}
      </Dialog.Trigger>


      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/40 transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col bg-page shadow-2xl transition-transform duration-200 outline-none data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full">
          <div className="relative flex h-16 items-center justify-center bg-surface px-4">
            <Dialog.Close aria-label={t("close")} className="absolute left-3 flex size-10 items-center justify-center rounded-full hover:bg-chip">
              <XIcon className="size-5" />
            </Dialog.Close>
            <Dialog.Title className="font-bold">{t("filters")}</Dialog.Title>
            <button type="button" onClick={() => apply({ sort: current.sort, q: current.q, sale: false, colors: [], priceFrom: "", priceTo: "" })} className="absolute right-4 text-sm font-bold text-muted hover:text-ink">
              {t("reset")}
            </button>
          </div>

          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
            <Group title={t("price")}>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <PriceInput label={t("from")} value={draft.priceFrom} onChange={(v) => setDraft({ ...draft, priceFrom: money(v) })} />
                <PriceInput label={t("to")} value={draft.priceTo} onChange={(v) => setDraft({ ...draft, priceTo: money(v) })} />
              </div>
              <button type="button" role="switch" aria-checked={draft.sale} onClick={() => setDraft({ ...draft, sale: !draft.sale })} className="mt-2 flex items-center justify-between py-2.5 text-left">
                {t("sale")}
                <span className={cn("flex h-7 w-12 items-center rounded-full p-0.5 transition-colors", draft.sale ? "bg-accent" : "bg-chip-hover")}>
                  <span className={cn("size-6 rounded-full bg-white shadow transition-transform", draft.sale && "translate-x-5")} />
                </span>
              </button>
            </Group>

            {palette.length > 0 && (
              <Group title={t("color")}>
                <div className="flex flex-wrap gap-2 pt-1">
                  {palette.map((c) => {
                    const on = draft.colors.includes(c.code);
                    return (
                      <button
                        key={c.code}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setDraft({ ...draft, colors: on ? draft.colors.filter((x) => x !== c.code) : [...draft.colors, c.code] })}
                        className={cn("flex h-10 items-center gap-2 rounded-full border-2 px-3 text-sm font-semibold", on ? "border-ink" : "border-transparent bg-chip hover:bg-chip-hover")}
                      >
                        <span className="relative flex size-5 items-center justify-center rounded-full border border-black/10" style={{ background: c.hex ?? MIX }}>
                          {on && <CheckIcon className="size-3" style={{ color: c.hex && isLight(c.hex) ? "#1f1f1f" : "#fff" }} />}
                        </span>
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </Group>
            )}
          </div>

          <div className="bg-surface p-3">
            <button type="button" onClick={() => apply(draft)} className="press h-13 w-full rounded-2xl bg-primary font-bold text-primary-ink hover:bg-primary-hover">
              {t("show")}
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const MIX = "conic-gradient(#e86b6b, #f2c94c, #7bc67b, #6ba3e8, #c58be8, #e86b6b)";

function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 170;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-[var(--radius-card)] bg-surface px-4 py-4">
      <h3 className="mb-1 font-display text-xl font-bold">{title}</h3>
      {children}
    </section>
  );
}

function PriceInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex h-12 items-center gap-2 rounded-xl bg-chip px-3 text-sm focus-within:ring-2 focus-within:ring-ink">
      <span className="text-muted">{label}</span>
      <input inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} className="w-full min-w-0 bg-transparent font-bold outline-none" />
      <span className="text-muted">
        <ManatSign />
      </span>
    </label>
  );
}
