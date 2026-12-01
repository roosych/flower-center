"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, api, type Paginated } from "@/lib/api/client";
import type { Product } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { PRODUCTS_KEY } from "./use-products";

/** The order add-ons are offered in ("Add to the order"), dragged into place. */
export function AddonOrderDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("products");
  const tc = useTranslations("common");
  const locale = useLocale() as ContentLocale;
  const queryClient = useQueryClient();
  const [order, setOrder] = useState<number[] | null>(null);
  const { data } = useQuery({
    queryKey: [...PRODUCTS_KEY, "addons-order"],
    queryFn: async () => (await api<Paginated<Product>>("/products?filter[type]=addon&sort=position&per_page=100")).data,
    enabled: open,
  });
  const ids = order ?? data?.map((p) => p.id) ?? [];

  const save = useMutation({
    mutationFn: () => api("/products/reorder", { method: "POST", body: JSON.stringify({ type: "addon", ids }) }),
    onSuccess: () => {
      toast.success(t("orderSaved"));
      queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
      setOrder(null);
      onOpenChange(false);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => { setOrder(null); onOpenChange(next); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("addonOrder")}</DialogTitle>
          <DialogDescription>{t("addonOrderHint")}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto rounded-lg border">
          <SortableList ids={ids} sortable onMove={(next) => setOrder(next.map(Number))}>
            {ids.map((id) => {
              const addon = data?.find((p) => p.id === id);
              if (!addon) return null;
              return (
                <SortableRow key={id} id={id} sortable>
                  {(handle) => (
                    <div className="flex items-center gap-3 px-2 py-2">
                      {handle}
                      {addon.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={addon.photo.conversions.thumb ?? addon.photo.url} alt="" className="h-10 w-8 rounded object-cover" />
                      ) : (
                        <span className="h-10 w-8 rounded bg-muted" />
                      )}
                      <span className="flex-1 truncate text-sm font-medium">{pick(addon.name, locale)}</span>
                      <span className="type-meta tabular-nums">{formatMoney(addon.quote.price)}</span>
                    </div>
                  )}
                </SortableRow>
              );
            })}
          </SortableList>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          <Button disabled={!order || save.isPending} onClick={() => save.mutate()}>
            {tc("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
