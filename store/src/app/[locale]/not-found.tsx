import { MessageCircleIcon, PhoneIcon } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { displayPhone } from "@/components/site-header";
import { getSite } from "@/lib/api";

/**
 * A page that is not there (an unknown address, a product taken off sale, an old link): what happened and the way
 * back (home, the catalog — the most popular first, a call). Kept light on purpose: Next renders this page into
 * every page's payload ahead of time, so no products here (a row of them weighed on every page and asked the API).
 */
export default async function NotFound() {
  const locale = await getLocale();
  // The site's settings are the layout's own request (one per page, shared).
  const [t, site] = await Promise.all([getTranslations("notFound"), getSite(locale)]);
  const whatsapp = site.shop.whatsapp ?? site.shop.phone;

  return (
    <div className="flex flex-col items-center gap-6 rounded-[2rem] bg-surface px-6 py-12 text-center sm:py-16">
      <LostFlower className="h-40 w-auto sm:h-48" />
      <div className="flex flex-col items-center gap-3">
        <p className="font-display text-sm font-bold tracking-[0.2em] text-accent">404</p>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("title")}</h1>
        <p className="max-w-md text-muted">{t("text")}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/${locale}`} className="press rounded-2xl bg-primary px-6 py-3 font-bold text-primary-ink hover:bg-primary-hover">
          {t("home")}
        </Link>
        <Link href={`/${locale}/catalog`} className="rounded-2xl bg-chip px-6 py-3 font-bold hover:bg-chip-hover">
          {t("catalog")}
        </Link>
      </div>
      {(site.shop.phone || whatsapp) && (
        <div className="flex flex-col items-center gap-2 text-sm text-muted">
          <p>{t("help")}</p>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 font-bold text-ink">
            {site.shop.phone && (
              <a href={`tel:${site.shop.phone}`} className="flex items-center gap-1.5 hover:text-accent">
                <PhoneIcon className="size-4" />
                {displayPhone(site.shop.phone)}
              </a>
            )}
            {whatsapp && (
              <a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-accent">
                <MessageCircleIcon className="size-4" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** A vase whose flower has dropped its head: line art in the site's colours. */
function LostFlower({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" fill="none" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {/* the floor */}
      <path d="M24 178h152" className="stroke-line" strokeWidth="3" />
      {/* the stem, bent over the rim, and a leaf */}
      <path d="M96 104c-2-26 2-48 14-62 8-9 20-10 27-3" className="stroke-olive" strokeWidth="4" />
      <path d="M99 78c-14-4-24 0-29 9 12 3 22 1 29-9Z" className="fill-olive/25 stroke-olive" strokeWidth="3" />
      {/* the drooping head */}
      <g className="stroke-accent" strokeWidth="3.5">
        <path d="M137 39c6 3 9 9 8 16" />
        <ellipse cx="146" cy="64" rx="9" ry="12" className="fill-accent/15" />
        <ellipse cx="136" cy="66" rx="8" ry="11" transform="rotate(20 136 66)" className="fill-accent/15" />
        <ellipse cx="156" cy="66" rx="8" ry="11" transform="rotate(-20 156 66)" className="fill-accent/15" />
      </g>
      {/* petals that fell */}
      <path d="M150 172c4-6 11-7 15-3-4 5-10 6-15 3Z" className="fill-accent/30 stroke-accent" strokeWidth="2.5" />
      <path d="M126 175c5-3 10-2 12 2-5 3-9 2-12-2Z" className="fill-accent/30 stroke-accent" strokeWidth="2.5" />
      {/* the vase */}
      <path
        d="M78 104h40c0 10-6 16-6 24 0 12 12 18 12 34 0 9-6 16-16 16H88c-10 0-16-7-16-16 0-16 12-22 12-34 0-8-6-14-6-24Z"
        className="fill-surface stroke-ink"
        strokeWidth="3.5"
      />
      <path d="M82 104h32" className="stroke-ink" strokeWidth="5" />
      <path d="M80 152c12 4 28 4 40 0" className="stroke-accent/50" strokeWidth="3" />
    </svg>
  );
}
