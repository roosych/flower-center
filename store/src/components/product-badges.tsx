import { FlameIcon, SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { Badge } from "@/lib/types";

const LOOK = {
  bestseller: { icon: FlameIcon, className: "bg-ink text-white" },
  new: { icon: SparklesIcon, className: "bg-olive text-white" },
} as const;

/** "Хит" and "Новинка" marks set in the panel (the sale shows as −N% on its own). */
export function ProductBadges({ badges, className }: { badges: Badge[]; className?: string }) {
  const t = useTranslations("product");
  const shown = badges.filter((b): b is keyof typeof LOOK => b in LOOK);
  if (shown.length === 0) return null;

  return (
    <span className={cn("flex flex-wrap gap-1", className)}>
      {shown.map((b) => {
        const { icon: Icon, className: look } = LOOK[b];
        return (
          <span key={b} className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold", look)}>
            <Icon className="size-3" />
            {t(`badge.${b}`)}
          </span>
        );
      })}
    </span>
  );
}
