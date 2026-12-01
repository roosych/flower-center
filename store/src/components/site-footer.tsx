import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { CategoryNode, Site } from "@/lib/types";
import { displayPhone } from "./site-header";
import { SiteLogo } from "./site-logo";

export async function SiteFooter({ site, categories }: { site: Site; categories: CategoryNode[] }) {
  const t = await getTranslations("footer");
  const { shop } = site;
  const pages = site.pages ?? [];

  return (
    <footer className="mt-auto bg-surface">
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.2fr_2fr_1fr_1fr]">
        <div className="flex flex-col items-start gap-2">
          <SiteLogo site={site} className="h-12 w-auto" />
        </div>
        <div>
          <p className="mb-3 font-display text-lg font-bold">{t("catalog")}</p>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {categories.flatMap((c) => [c, ...c.children]).map((c) => (
              <li key={c.id}>
                <Link href={c.path} className="text-muted hover:text-ink">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {pages.length > 0 && (
          <div>
            <p className="mb-3 font-display text-lg font-bold">{t("customers")}</p>
            <ul className="flex flex-col gap-2 text-sm">
              {pages.map((page) => (
                <li key={page.path}>
                  <Link href={page.path} className="text-muted hover:text-ink">
                    {page.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-2 text-sm">
          <p className="mb-1 font-display text-lg font-bold">{t("contacts")}</p>
          {shop.phone && (
            <a href={`tel:${shop.phone}`} className="font-bold hover:underline">
              {displayPhone(shop.phone)}
            </a>
          )}
          {shop.email && (
            <a href={`mailto:${shop.email}`} className="text-muted hover:text-ink">
              {shop.email}
            </a>
          )}
          {shop.instagram && (
            <a href={shop.instagram} target="_blank" rel="noopener" className="text-muted hover:text-ink">
              Instagram
            </a>
          )}
          {shop.address && <p className="text-muted">{shop.address}</p>}
          {shop.working_hours && <p className="text-muted">{shop.working_hours}</p>}
        </div>
      </div>
      <div className="border-t border-line py-5 text-center text-xs text-muted">
        {t("rights", { year: new Date().getFullYear(), name: shop.name })}
      </div>
    </footer>
  );
}
