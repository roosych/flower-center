import Image from "next/image";
import { cn } from "@/lib/cn";
import type { Site } from "@/lib/types";

/**
 * The shop's logo: the one uploaded in the panel (Settings → Brand). Until there is one, the round mark that ships with
 * the site (public/icon.png, no name on it) and the shop's name beside it: a fresh install is named by its settings.
 */
export function SiteLogo({ site, className, priority }: { site: Site; className?: string; priority?: boolean }) {
  const logo = site.brand?.logo;
  if (logo) return <Image src={logo.url} alt={site.shop.name} width={logo.width} height={logo.height} priority={priority} className={className} />;

  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <Image src="/icon.png" alt="" width={192} height={192} priority={priority} className="aspect-square h-full w-auto" />
      <span className="font-display text-xl leading-tight font-bold">{site.shop.name}</span>
    </span>
  );
}
