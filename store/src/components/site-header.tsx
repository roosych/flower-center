import { getLocale } from "next-intl/server";
import Link from "next/link";
import type { Site } from "@/lib/types";
import { CartButton } from "./cart-button";
import { ContactButton } from "./contact-button";
import { LocaleSwitch } from "./locale-switch";
import { LiveSearchField } from "./search-box";
import { SiteLogo } from "./site-logo";

/** "+994552223344" → "+994 55 222 33 44". */
export function displayPhone(phone: string) {
  const m = phone.match(/^\+994(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+994 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone;
}

export async function SiteHeader({ site }: { site: Site }) {
  const locale = await getLocale();
  const whatsapp = site.shop.whatsapp ?? site.shop.phone;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-page/90 backdrop-blur">
      {/* From lg a grid of three: the search exactly in the middle, the sides equal (the right side kept narrow for it). */}
      <div className="mx-auto flex h-18 w-full max-w-[1440px] items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,400px)_minmax(0,1fr)]">
        <Link href={`/${locale}`} className="flex shrink-0 items-center gap-3">
          <SiteLogo site={site} priority className="h-12 w-auto" />
        </Link>

        {/* Live: the products found show in place of the page (SearchArea). On a phone the field is on the page. */}
        <LiveSearchField className="hidden max-w-md flex-1 md:flex lg:max-w-none" />

        <div className="ml-auto flex min-w-0 items-center gap-2 lg:justify-self-end">
          {/* Call or WhatsApp: one button, the number and the chat in the card it opens. */}
          <ContactButton phone={site.shop.phone} phoneLabel={site.shop.phone ? displayPhone(site.shop.phone) : null} whatsapp={whatsapp} />
          <LocaleSwitch />
          <span className="hidden sm:contents">
            <CartButton />
          </span>
        </div>
      </div>
    </header>
  );
}
