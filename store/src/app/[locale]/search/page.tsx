import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { CatalogListing } from "@/components/catalog-listing";
import { SearchBox } from "@/components/search-box";
import { ListingSkeleton } from "@/components/skeletons";

export async function generateMetadata({ params }: PageProps<"/[locale]/search">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "search" });

  // Results of a search are not pages for search engines (endless, and the same products as the catalog).
  return { title: t("title"), robots: { index: false, follow: true } };
}

/**
 * The full results of a search (Enter in the live search, "Show all N", a shared link): the field at the top, then the
 * results as the catalog lists them — the same sort, filters and pages, with the query kept in the address.
 */
export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/search">) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const t = await getTranslations("search");
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-4xl font-bold tracking-tight">{q ? t("results", { q }) : t("title")}</h1>
        {/* Keyed by the query: going back to an earlier search shows its words, not the last typed. */}
        <SearchBox key={q} initial={q} autoFocus={!q} />
      </div>
      {q ? (
        <Suspense key={JSON.stringify(query)} fallback={<ListingSkeleton />}>
          <CatalogListing locale={locale} path={`/${locale}/search`} params={query} />
        </Suspense>
      ) : (
        <p className="text-muted">{t("hint")}</p>
      )}
    </div>
  );
}
