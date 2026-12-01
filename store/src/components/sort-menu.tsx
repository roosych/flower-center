"use client";

import { Menu } from "@base-ui/react/menu";
import { ArrowUpDownIcon, CheckIcon, ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type Option = { key: string; label: string; href: string; current: boolean };

/** The sort on a phone, where the pills do not fit beside "Filters": one button with the current sort, the rest in a list under it. */
export function SortMenu({ label, options }: { label: string; options: Option[] }) {
  const current = options.find((o) => o.current) ?? options[0];

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        className="flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-bold hover:bg-chip-hover data-[popup-open]:bg-chip-hover"
      >
        <ArrowUpDownIcon className="size-4" />
        {current.label}
        <ChevronDownIcon className="size-4 text-muted" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="start" className="z-40">
          <Menu.Popup className="flex min-w-48 flex-col rounded-2xl bg-surface p-1.5 shadow-[0_8px_32px_rgba(35,33,28,0.18)] outline-none">
            {options.map((o) => (
              <Menu.LinkItem
                key={o.key}
                render={<Link href={o.href} scroll={false} />}
                closeOnClick
                aria-current={o.current || undefined}
                className={cn(
                  "flex h-10 items-center justify-between gap-4 rounded-xl px-3 text-sm font-bold outline-none data-[highlighted]:bg-chip",
                  !o.current && "text-muted",
                )}
              >
                {o.label}
                {o.current && <CheckIcon className="size-4 text-accent" />}
              </Menu.LinkItem>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
