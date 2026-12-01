"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpRightIcon, ChevronsUpDownIcon, ChevronLeftIcon, ChevronRightIcon, EllipsisIcon, SearchIcon, XIcon, type LucideIcon } from "lucide-react";
import { Hint } from "@/components/hint";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableCell, TableHead, TableRow } from "@/components/ui/table";
import { toneFill, toneSurface, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

/**
 * Building blocks every list screen (trips, drivers, vehicles, zones, rates) is made of,
 * so they share one toolbar, one table frame, one empty state and one pagination.
 */

/** Search on the left, filters next to it, result count on the right. */
export function ListToolbar({
  search,
  onSearch,
  placeholder,
  count,
  children,
  actions,
  className,
}: {
  search?: string;
  onSearch?: (value: string) => void;
  placeholder?: string;
  /** e.g. "150 trips". */
  count?: React.ReactNode;
  /** Filter controls. */
  children?: React.ReactNode;
  /** Buttons at the far right, after the count (e.g. "Add zone"). */
  actions?: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("dataList");
  placeholder ??= t("search");
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {onSearch && (
        <InputGroup className="w-full bg-card sm:w-72">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={search ?? ""}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
          />
          {search && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label={t("clearSearch")} onClick={() => onSearch("")}>
                <XIcon />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      )}
      {children}
      {count != null && <div className="type-meta ml-auto tabular-nums">{count}</div>}
      {actions && <div className={cn("flex items-center gap-2", count == null && "ml-auto")}>{actions}</div>}
    </div>
  );
}

/** The card a table sits in. Clips the corners without becoming a scroll container, so the header can stick. */
export function ListFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("overflow-clip rounded-xl border bg-card shadow-xs", className)}>{children}</div>;
}

/** A table whose header sticks under the top bar while the page scrolls. */
export function ListTable({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Table
      containerClassName="min-[1400px]:overflow-visible"
      className={cn(
        "[&_th]:sticky [&_th]:top-0 lg:[&_th]:top-(--header-height) [&_th]:z-[1] [&_th]:bg-muted/60 [&_th]:backdrop-blur",
        "[&_th]:type-label [&_th]:h-9 [&_th]:text-muted-foreground [&_td]:py-3 [&_th:first-child]:pl-4 [&_td:first-child]:pl-4",
        "[&_th:last-child]:pr-4 [&_td:last-child]:pr-4",
        // Below a wide desktop the cells wrap instead of pushing the last columns out of the card.
        "max-2xl:[&_td]:whitespace-normal max-2xl:[&_td]:px-2 max-2xl:[&_th]:px-2",
        // A phone has no room for the roomy desktop padding.
        "max-md:[&_td]:whitespace-normal max-md:[&_td]:px-2 max-md:[&_th]:px-2 max-md:[&_th:first-child]:pl-3 max-md:[&_td:first-child]:pl-3",
        className,
      )}
    >
      {children}
    </Table>
  );
}

/** A row that opens something on click: pointer, hover tint and a chevron that slides in. */
/**
 * A table row that opens on click or Enter. With `href`, a Ctrl/Cmd or middle click opens that page
 * in a new tab, the way a link would, while a plain click still does `onOpen` (usually a quick-look sheet).
 */
export function ClickableRow({
  onOpen,
  href,
  className,
  children,
  ...props
}: React.ComponentProps<typeof TableRow> & { onOpen?: () => void; href?: string }) {
  const own = (event: React.MouseEvent) => !(event.target as HTMLElement).closest("a, button, [role=menuitem]");

  // Nothing to open (e.g. the person may only read this list): a plain row.
  if (!onOpen) {
    return (
      <TableRow className={className} {...props}>
        {children}
      </TableRow>
    );
  }

  return (
    <TableRow
      tabIndex={0}
      onClick={(event) => {
        // Buttons, links and menus inside the row do their own thing.
        if (!own(event)) return;
        if (href && (event.metaKey || event.ctrlKey)) {
          window.open(href, "_blank");
          return;
        }
        onOpen();
      }}
      onAuxClick={(event) => {
        if (href && event.button === 1 && own(event)) window.open(href, "_blank");
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
      className={cn("group/row cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none", className)}
      {...props}
    >
      {children}
    </TableRow>
  );
}

/** Last cell of a clickable row. With `href`, a visible button that goes straight to the record's page. */
export function RowChevron({ href, label }: { href?: string; label?: string }) {
  const t = useTranslations("dataList");
  label ??= t("open");
  if (href) {
    return (
      <TableCell className="w-8 px-1">
        <Hint label={label}>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            nativeButton={false}
            render={<Link href={href} />}
            className="text-muted-foreground group-hover/row:bg-background group-hover/row:text-foreground group-hover/row:shadow-xs hover:text-primary"
          >
            <ArrowUpRightIcon />
          </Button>
        </Hint>
      </TableCell>
    );
  }

  return (
    <TableCell className="w-8 text-muted-foreground">
      <ChevronRightIcon className="size-4 opacity-0 transition-all group-hover/row:translate-x-0.5 group-hover/row:opacity-100 group-focus-visible/row:opacity-100" />
    </TableCell>
  );
}

export function SkeletonRows({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return Array.from({ length: rows }).map((_, i) => (
    <TableRow key={i} className="hover:bg-transparent">
      {Array.from({ length: columns }).map((__, j) => (
        <TableCell key={j}>
          <Skeleton className={cn("h-4", j === 0 ? "w-24" : "w-full max-w-32")} />
        </TableCell>
      ))}
    </TableRow>
  ));
}

/** Empty state for a list: what is missing, why it matters and the one action that fixes it. */
export function ListEmpty({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <Empty className={cn("py-12", className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

/** ListEmpty spanning a whole table row. */
export function EmptyRow({ columns, ...props }: React.ComponentProps<typeof ListEmpty> & { columns: number }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={columns} className="p-0">
        <ListEmpty {...props} />
      </TableCell>
    </TableRow>
  );
}

/** "1–25 of 150" with previous / next arrows. */
export function ListPagination({
  meta,
  onPage,
  noun,
}: {
  meta: { current_page: number; last_page: number; per_page: number; total: number };
  onPage: (page: number) => void;
  noun?: string;
}) {
  const t = useTranslations("dataList");
  noun ??= t("results");
  if (meta.total === 0) return null;
  const first = (meta.current_page - 1) * meta.per_page + 1;
  const last = Math.min(meta.current_page * meta.per_page, meta.total);

  return (
    <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5">
      <span className="type-meta tabular-nums">
        {t("range", { first, last, total: meta.total, noun })}
      </span>
      {meta.last_page > 1 && (
        <div className="flex items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("previous")}
            disabled={meta.current_page <= 1}
            onClick={() => onPage(meta.current_page - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <span className="type-meta px-1 tabular-nums">
            {meta.current_page} / {meta.last_page}
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("next")}
            disabled={meta.current_page >= meta.last_page}
            onClick={() => onPage(meta.current_page + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </div>
      )}
    </div>
  );
}

export interface RowAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
}

/** The ⋯ menu at the end of a row. Destructive actions go last, after a separator. */
export function RowActions({ actions, label }: { actions: RowAction[]; label?: string }) {
  const t = useTranslations("dataList");
  label ??= t("rowActions");
  const regular = actions.filter((a) => !a.destructive);
  const destructive = actions.filter((a) => a.destructive);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={label} />}>
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          {regular.map(({ label: text, icon: Icon, onSelect }) => (
            <DropdownMenuItem key={text} onClick={onSelect}>
              <Icon /> {text}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {destructive.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {destructive.map(({ label: text, icon: Icon, onSelect }) => (
                <DropdownMenuItem key={text} variant="destructive" onClick={onSelect}>
                  <Icon /> {text}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export const initials = (name: string | null | undefined) =>
  (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

/** Initials avatar, optionally with a status dot in a tone colour. */
export function PersonAvatar({
  name,
  src,
  tone,
  className,
}: {
  name: string | null | undefined;
  /** The person's photo (`avatar_url`); without it, the initials. */
  src?: string | null;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar className={cn("size-8", className)}>
        {src && <AvatarImage src={src} alt="" />}
        <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{initials(name)}</AvatarFallback>
      </Avatar>
      {tone && (
        <span
          className={cn(
            "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-card",
            toneFill[tone],
          )}
        />
      )}
    </span>
  );
}

/** One figure in the summary strip above a list. */
export interface SummaryItem {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  tone: Tone;
  /** Small line under the label, e.g. "2 expire this month". */
  hint?: React.ReactNode;
  /** Click to filter the list by this figure. */
  onSelect?: () => void;
  active?: boolean;
}

export function SummaryStrip({ items }: { items: SummaryItem[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ label, value, icon: Icon, tone, hint, onSelect, active }) => {
        const content = (
          <>
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", toneSurface[tone])}>
              <Icon className="size-4" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-xl font-semibold tabular-nums leading-tight">{value}</span>
              <span className="truncate text-sm font-medium">{label}</span>
              {hint && <span className="type-meta truncate">{hint}</span>}
            </span>
          </>
        );
        const base = "flex items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-xs";

        return onSelect ? (
          <button
            key={label}
            type="button"
            onClick={onSelect}
            aria-pressed={active}
            className={cn(base, "transition-colors hover:border-primary/40", active && "border-primary ring-1 ring-primary")}
          >
            {content}
          </button>
        ) : (
          <div key={label} className={base}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

/**
 * A column heading that sorts the list: a click sorts by it ascending, a second click descending.
 * `sort` is the list's current sort in the API's form ("name", "-created_at").
 */
export function SortableHead({
  field,
  sort,
  onSort,
  children,
  className,
}: {
  field: string;
  sort: string;
  onSort: (sort: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("dataList");
  const active = sort.replace(/^-/, "") === field;
  const descending = active && sort.startsWith("-");
  const Icon = !active ? ChevronsUpDownIcon : descending ? ArrowDownIcon : ArrowUpIcon;

  return (
    <TableHead className={className} aria-sort={active ? (descending ? "descending" : "ascending") : "none"}>
      <button
        type="button"
        onClick={() => onSort(active && !descending ? `-${field}` : field)}
        className={cn("-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 [letter-spacing:inherit] [text-transform:inherit] hover:text-foreground", active && "text-foreground")}
        title={t("sortBy")}
      >
        {children}
        <Icon className={cn("size-3.5", !active && "opacity-40")} />
      </button>
    </TableHead>
  );
}
