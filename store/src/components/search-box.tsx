"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useLiveSearch } from "@/lib/live-search";

type FieldProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  autoFocus?: boolean;
  className?: string;
};

/** The look of the search field: a white pill with a magnifier and × to clear. */
function SearchInput({ value, onChange, onSubmit, autoFocus = false, className }: FieldProps) {
  const t = useTranslations("search");
  const locale = useLocale();

  return (
    <form
      role="search"
      action={`/${locale}/search`}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className={cn("flex h-11 items-center gap-2 rounded-full bg-surface pr-1.5 pl-4 focus-within:ring-2 focus-within:ring-ink/15", className)}
    >
      <SearchIcon className="size-5 shrink-0 text-muted" />
      <input
        type="search"
        name="q"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("placeholder")}
        aria-label={t("title")}
        maxLength={100}
        autoFocus={autoFocus}
        enterKeyHint="search"
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label={t("clear")}
          onClick={() => onChange("")}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-ink"
        >
          <XIcon className="size-4" />
        </button>
      )}
    </form>
  );
}

/** The search page's own field: Enter opens the results of what is typed (the full list, with filters and pages). */
export function SearchBox({ initial = "", autoFocus = false, className }: { initial?: string; autoFocus?: boolean; className?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const go = () => {
    const q = value.trim();
    router.push(q ? `/${locale}/search?q=${encodeURIComponent(q)}` : `/${locale}/search`);
  };

  return <SearchInput value={value} onChange={setValue} onSubmit={go} autoFocus={autoFocus} className={className} />;
}

/**
 * The live search's field (the header on a wide screen, the top of the page on a phone): the products found show in
 * place of the page as the visitor types (SearchArea); Enter opens the full results page.
 */
export function LiveSearchField({ className }: { className?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const { query, setQuery } = useLiveSearch();

  return (
    <SearchInput
      value={query}
      onChange={setQuery}
      onSubmit={() => query.trim() && router.push(`/${locale}/search?q=${encodeURIComponent(query.trim())}`)}
      className={className}
    />
  );
}
