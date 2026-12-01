"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CATEGORY_ICON_GROUPS, CategoryIcon } from "@/lib/category-icons";
import { cn } from "@/lib/utils";

/** A line icon from the shop's set, chosen from a grid; "none" clears it. */
export function IconPicker({
  label,
  value,
  onChange,
  hint,
  className,
  clearable = true,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  hint?: React.ReactNode;
  className?: string;
  /** Offer "no icon" (off where an icon is required). */
  clearable?: boolean;
}) {
  const t = useTranslations("iconPicker");
  const [open, setOpen] = useState(false);

  return (
    <Field className={className}>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger render={<Button type="button" variant="outline" className="h-10 justify-start gap-3" />}>
            <span className={cn("flex size-7 items-center justify-center rounded-md", value ? "bg-primary/10 text-primary" : "border border-dashed")}>
              <CategoryIcon name={value} className="size-4" />
            </span>
            {value ? t("change") : t("choose")}
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[22rem] p-3">
            <div className="flex max-h-80 flex-col gap-3 overflow-y-auto">
              {CATEGORY_ICON_GROUPS.map((group) => (
                <div key={group.key} className="flex flex-col gap-1.5">
                  <span className="type-meta">{t(`groups.${group.key}`)}</span>
                  <div className="grid grid-cols-7 gap-1">
                    {Object.keys(group.icons).map((name) => (
                      <button
                        key={name}
                        type="button"
                        title={name}
                        aria-label={name}
                        aria-pressed={value === name}
                        onClick={() => {
                          onChange(name);
                          setOpen(false);
                        }}
                        className={cn(
                          "relative flex aspect-square items-center justify-center rounded-lg border border-transparent text-foreground/80 transition-colors hover:bg-muted",
                          value === name && "border-primary bg-primary/10 text-primary",
                        )}
                      >
                        <CategoryIcon name={name} className="size-5" />
                        {value === name && <CheckIcon className="absolute right-0.5 top-0.5 size-3" />}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        {value && clearable && (
          <Button type="button" variant="ghost" size="icon" aria-label={t("clear")} onClick={() => onChange(null)}>
            <XIcon />
          </Button>
        )}
      </div>
      {hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );
}
