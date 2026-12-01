"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarOffIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame } from "@/components/data-list";
import { DateField } from "@/components/date-field";
import type { FieldErrors } from "@/components/form-fields";
import { PageSkeleton } from "@/components/require-permission";
import { TranslatableField } from "@/components/translatable-field";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import { date as formatDate } from "@/lib/format";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";
import { CLOSURES_KEY, useClosures } from "./use-delivery";

/** Days without delivery: holidays, inventory. Customers see the reason. */
export function ClosuresTab() {
  const t = useTranslations("delivery");
  const tc = useTranslations("common");
  const can = useCan();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const { data } = useClosures();
  const [day, setDay] = useState("");
  const [reason, setReason] = useState<Translated>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const editable = can("delivery.manage");

  const add = useMutation({
    mutationFn: () => api("/delivery/closures", { method: "POST", body: JSON.stringify({ date: day, reason }) }),
    onSuccess: () => {
      toast.success(t("closureAdded"));
      setDay("");
      setReason({});
      queryClient.invalidateQueries({ queryKey: CLOSURES_KEY });
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
      else toast.error(tc("somethingWrong"));
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api(`/delivery/closures/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLOSURES_KEY }),
  });

  if (!data) return <PageSkeleton />;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <ListFrame>
        {data.length === 0 ? (
          <ListEmpty icon={CalendarOffIcon} title={t("noClosures")} description={t("noClosuresText")} />
        ) : (
          <div className="divide-y">
            {data.map((closure) => (
              <div key={closure.id} className="flex items-center gap-4 px-4 py-3">
                <span className="w-28 font-semibold tabular-nums">{formatDate(closure.date)}</span>
                <span className="flex-1 text-sm text-muted-foreground">{pick(closure.reason, locale) || "—"}</span>
                {editable && (
                  <Button variant="ghost" size="icon-sm" aria-label={tc("delete")} onClick={() => remove.mutate(closure.id)}>
                    <Trash2Icon />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </ListFrame>
      {editable && (
        <form
          className="flex h-fit flex-col gap-3 rounded-xl border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setErrors({});
            add.mutate();
          }}
        >
          <span className="text-sm font-medium">{t("addClosure")}</span>
          <DateField label={t("closureDate")} name="date" value={day} onChange={setDay} errors={errors} minDate={new Date()} />
          <TranslatableField label={t("closureReason")} name="reason" value={reason} onChange={setReason} errors={errors} maxLength={100} placeholder={t("closureReasonPlaceholder")} />
          <Button type="submit" disabled={!day || add.isPending}>
            <PlusIcon /> {t("addClosure")}
          </Button>
        </form>
      )}
    </div>
  );
}
