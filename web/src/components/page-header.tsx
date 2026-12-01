import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The one page header used by every screen: optional back link, H1 with inline meta (badges),
 * a one-line description and the page's primary actions on the right.
 */
export function PageHeader({
  title,
  description,
  back,
  meta,
  actions,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Link to the parent screen, e.g. { href: "/trips", label: "Trips" }. */
  back?: { href: string; label: string };
  /** Badges or short facts shown next to the title. */
  meta?: React.ReactNode;
  /** Primary actions, right-aligned. */
  actions?: React.ReactNode;
  /** Extra row under the header (tabs, filters). */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-4", className)}>
      {back && (
        <Link
          href={back.href}
          className="type-meta inline-flex w-fit items-center gap-1 font-medium transition-colors hover:text-foreground"
        >
          <ArrowLeftIcon className="size-3.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="type-page-title">{title}</h1>
            {meta}
          </div>
          {description && <div className="text-sm text-muted-foreground">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Section heading inside a page (between cards or groups of cards). */
export function SectionHeader({
  title,
  description,
  icon: Icon,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="type-section-title flex items-center gap-2">
          {Icon && <Icon className="size-4 text-muted-foreground" />}
          {title}
        </h2>
        {description && <p className="type-meta">{description}</p>}
      </div>
      {actions}
    </div>
  );
}
