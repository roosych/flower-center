import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { Crumb } from "@/lib/types";

/** The API gives full addresses (for JSON-LD); links on the site use their path. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="breadcrumbs" className="flex flex-wrap items-center gap-1 text-sm text-muted">
      {crumbs.map((crumb, i) => {
        const last = i === crumbs.length - 1;
        return (
          <span key={crumb.url} className="flex items-center gap-1">
            {last ? (
              <span className="text-ink">{crumb.name}</span>
            ) : (
              <>
                <Link href={new URL(crumb.url).pathname} className="hover:text-ink">
                  {crumb.name}
                </Link>
                <ChevronRightIcon className="size-3.5" />
              </>
            )}
          </span>
        );
      })}
    </nav>
  );
}
