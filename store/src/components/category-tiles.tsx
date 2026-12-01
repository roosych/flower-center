import { PercentIcon, RoseIcon, SparklesIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CategoryIcon } from "@/lib/category-icons";
import type { CategoryNode } from "@/lib/types";

/**
 * The catalog as a row of round pictures with the name under each, scrolling sideways (as in the sample app): on a
 * phone and a tablet, where the menu on the left is not shown, the front page has no other way into the catalog.
 * "Sale" (when there is one), "All flowers" and "Build a bouquet" (when there is one) first, then the top-level
 * categories in the menu's order.
 */
export async function CategoryTiles({ locale, categories, sale, mix }: { locale: string; categories: CategoryNode[]; sale: boolean; mix?: string | null }) {
  const t = await getTranslations("nav");

  return (
    <nav aria-label={t("title")} className="-mx-4 sm:-mx-6 lg:hidden">
      <ul className="no-scrollbar flex gap-1 overflow-x-auto px-3 sm:px-5">
        {sale && (
          <Tile href={`/${locale}/catalog?sale=1`} name={t("sale")}>
            <PercentIcon className="size-9 text-accent" strokeWidth={2.5} />
          </Tile>
        )}
        <Tile href={`/${locale}/catalog`} name={t("all")}>
          <RoseIcon className="size-9 text-accent" />
        </Tile>
        {mix && (
          <Tile href={mix} name={t("build")}>
            <SparklesIcon className="size-9 text-primary" />
          </Tile>
        )}
        {categories.map((c) => (
          <Tile key={c.id} href={c.path} name={c.name}>
            {c.image ? (
              <Image src={c.image.thumb} alt="" width={160} height={160} className="size-full object-cover" />
            ) : (
              <CategoryIcon name={c.icon} className="size-9 text-olive" />
            )}
          </Tile>
        ))}
      </ul>
    </nav>
  );
}

function Tile({ href, name, children }: { href: string; name: string; children: React.ReactNode }) {
  return (
    <li className="shrink-0">
      <Link href={href} className="group flex w-21 flex-col items-center gap-1.5 px-0.5 text-center">
        <span className="flex size-18 items-center justify-center overflow-hidden rounded-full bg-surface transition-transform group-hover:scale-105">
          {children}
        </span>
        <span className="line-clamp-2 text-[13px] leading-tight font-semibold">{name}</span>
      </Link>
    </li>
  );
}
