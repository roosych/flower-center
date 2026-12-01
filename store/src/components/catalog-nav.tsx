"use client";

import { ChevronDownIcon, Flower2Icon, PercentIcon, RoseIcon, SparklesIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { CategoryLink, CategoryNode } from "@/lib/types";

/**
 * The catalog on the left of every page: the sale, everything, "Build a bouquet" (the mixed bouquet, when the shop
 * has one), then categories with their subcategories.
 */
export function CatalogNav({ categories, mix }: { categories: CategoryNode[]; mix?: string | null }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const sale = useSearchParams().get("sale") === "1";
  const all = `/${locale}/catalog`;

  return (
    <nav className="sticky top-24 flex flex-col gap-1">
      <h2 className="mb-2 px-3 font-display text-xl font-bold">{t("title")}</h2>
      <NavLink href={`${all}?sale=1`} active={pathname === all && sale} icon={<PercentIcon className="size-5 text-accent" />}>
        {t("sale")}
      </NavLink>
      <NavLink href={all} active={pathname === all && !sale} icon={<RoseIcon className="size-5 text-accent" />}>
        {t("all")}
      </NavLink>
      {mix && (
        <NavLink href={mix} active={pathname === mix} icon={<SparklesIcon className="size-5 text-primary" />}>
          {t("build")}
        </NavLink>
      )}
      {categories.map((category) => {
        const open = pathname === category.path || category.children.some((c) => c.path === pathname);

        return (
          <div key={category.id}>
            <NavLink
              href={category.path}
              active={pathname === category.path}
              icon={<Thumb category={category} />}
              more={category.children.length > 0 ? open : undefined}
            >
              {category.name}
            </NavLink>
            {open && category.children.length > 0 && (
              <div className="mt-1 mb-2 ml-[1.625rem] flex flex-col gap-0.5 border-l-2 border-line pl-4">
                {category.children.map((child) => {
                  const active = pathname === child.path;

                  return (
                    <Link
                      key={child.id}
                      href={child.path}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative rounded-xl px-3 py-2 text-[15px] leading-tight",
                        active ? "bg-surface font-bold text-ink shadow-sm" : "text-ink/80 hover:bg-surface/60 hover:text-ink",
                      )}
                    >
                      {/* The line on the left lights up beside the chosen one. */}
                      {active && <span className="absolute top-1.5 bottom-1.5 -left-[1.125rem] w-0.5 rounded-full bg-accent" />}
                      {child.name}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/** `more`: the category has subcategories (true when they are shown under it), so a chevron says there is more inside. */
function NavLink({
  href,
  active,
  icon,
  more,
  children,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  more?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn("flex items-center gap-3 rounded-2xl px-2 py-1.5 text-base leading-tight", active ? "bg-surface font-bold shadow-sm" : "hover:bg-surface/60")}
    >
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full">{icon}</span>
      <span className="flex-1">{children}</span>
      {more !== undefined && <ChevronDownIcon className={cn("mr-1 size-4 shrink-0 text-muted transition-transform", !more && "-rotate-90")} />}
    </Link>
  );
}

function Thumb({ category }: { category: CategoryLink }) {
  return category.image ? (
    <Image src={category.image.thumb} alt="" width={40} height={40} className="size-10 object-cover" />
  ) : (
    <Flower2Icon className="size-5 text-muted" />
  );
}
