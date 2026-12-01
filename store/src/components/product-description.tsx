"use client";

import { ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A product's description: a long one folded to a few lines with "more", across the whole card. `inWindow` (the
 * product over a list): opened, it scrolls inside its own box instead of stretching the window down; on a phone the
 * window is the whole screen and scrolls by itself, so there it simply opens. `title` false: no heading and no rule above (the mixed bouquet, under its name).
 */
export function ProductDescription({ text, inWindow = false, title = true, className }: { text: string; inWindow?: boolean; title?: boolean; className?: string }) {
  const t = useTranslations("product");
  const [open, setOpen] = useState(false);
  const long = text.length > 320;

  return (
    <div className={cn("flex flex-col gap-1", title && "border-t border-line pt-5", className)}>
      {title && <span className="text-sm font-bold">{t("description")}</span>}
      <p
        className={cn(
          "leading-relaxed whitespace-pre-line text-ink/85",
          long && !open && "line-clamp-4",
          long && open && inWindow && "sm:max-h-64 sm:overflow-y-auto sm:overscroll-contain sm:pr-3",
        )}
      >
        {text}
      </p>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="flex w-fit items-center gap-1 text-sm font-bold text-muted hover:text-ink">
          {open ? t("less") : t("moreText")}
          <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}
