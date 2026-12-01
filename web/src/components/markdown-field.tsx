"use client";

import { BoldIcon, Heading2Icon, Heading3Icon, LinkIcon, ListIcon, ListOrderedIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import Markdown from "react-markdown";
import type { FieldErrors } from "@/components/form-fields";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { CONTENT_LOCALES, type ContentLocale, type Translated } from "@/lib/translations";
import { cn } from "@/lib/utils";

type Edit = { text: string; start: number; end: number };

/** What a toolbar button does to the text around the selection; the result is selected (or the cursor placed). */
const ACTIONS: Record<"h2" | "h3" | "bold" | "list" | "ordered" | "link", (text: string, start: number, end: number, placeholder: string) => Edit> = {
  h2: (text, start, end) => prefixLines(text, start, end, () => "## "),
  h3: (text, start, end) => prefixLines(text, start, end, () => "### "),
  list: (text, start, end) => prefixLines(text, start, end, () => "- "),
  ordered: (text, start, end) => prefixLines(text, start, end, (i) => `${i + 1}. `),
  bold: (text, start, end, placeholder) => {
    const inner = text.slice(start, end) || placeholder;
    return { text: text.slice(0, start) + `**${inner}**` + text.slice(end), start: start + 2, end: start + 2 + inner.length };
  },
  // The address is selected after: typed over at once.
  link: (text, start, end, placeholder) => {
    const label = text.slice(start, end) || placeholder;
    const inserted = `[${label}](https://)`;
    const urlStart = start + label.length + 3;
    return { text: text.slice(0, start) + inserted + text.slice(end), start: urlStart, end: urlStart + "https://".length };
  },
};

/** "## " (or "- ", "1. ") before every line the selection touches; a heading mark already there is replaced. */
function prefixLines(text: string, start: number, end: number, prefix: (index: number) => string): Edit {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const toBreak = text.indexOf("\n", end);
  const to = toBreak === -1 ? text.length : toBreak;
  const lines = text
    .slice(from, to)
    .split("\n")
    .map((line, i) => prefix(i) + line.replace(/^(#{1,6}\s+|[-*+]\s+|\d+\.\s+)/, ""));
  const block = lines.join("\n");

  return { text: text.slice(0, from) + block + text.slice(to), start: from + block.length, end: from + block.length };
}

/**
 * A long text in Azerbaijani and Russian, written in Markdown with a toolbar (headings, bold, lists, a link), and a
 * preview of how the site shows it. For text pages: the owner never has to know the marks, the buttons put them in.
 */
export function MarkdownField({
  label,
  name,
  value,
  onChange,
  errors,
  hint,
  maxLength,
}: {
  label: string;
  name: string;
  value: Translated | null;
  onChange: (value: Translated) => void;
  errors?: FieldErrors;
  hint?: React.ReactNode;
  maxLength?: number;
}) {
  const t = useTranslations("markdown");
  const tt = useTranslations("translatable");
  const area = useRef<HTMLTextAreaElement>(null);
  const [locale, setLocale] = useState<ContentLocale>("az");
  const [preview, setPreview] = useState(false);
  const errorFor = (code: ContentLocale) => errors?.[`${name}.${code}`] ?? (code === "az" ? errors?.[name] : undefined);
  const [seenErrors, setSeenErrors] = useState(errors);
  if (seenErrors !== errors) {
    setSeenErrors(errors);
    const first = CONTENT_LOCALES.find((code) => errorFor(code));
    if (first) setLocale(first);
  }
  const text = value?.[locale] ?? "";
  const shown = text || (locale !== "az" ? (value?.az ?? "") : "");
  const messages = errorFor(locale);
  const id = `${name}.${locale}`;

  const apply = (action: keyof typeof ACTIONS) => {
    const el = area.current;
    if (!el) return;
    const edit = ACTIONS[action](el.value, el.selectionStart, el.selectionEnd, t("placeholder"));
    onChange({ ...value, [locale]: edit.text });
    // After React has written the new text into the box.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(edit.start, edit.end);
    });
  };

  const tools: { action: keyof typeof ACTIONS; icon: typeof BoldIcon }[] = [
    { action: "h2", icon: Heading2Icon },
    { action: "h3", icon: Heading3Icon },
    { action: "bold", icon: BoldIcon },
    { action: "list", icon: ListIcon },
    { action: "ordered", icon: ListOrderedIcon },
    { action: "link", icon: LinkIcon },
  ];

  return (
    <Field data-invalid={messages ? true : undefined}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <div className="flex rounded-md border p-0.5 text-[11px] font-semibold uppercase" role="tablist" aria-label={tt("language")}>
          {CONTENT_LOCALES.map((code) => (
            <button
              key={code}
              type="button"
              role="tab"
              aria-selected={code === locale}
              onClick={() => setLocale(code)}
              className={cn(
                "flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors",
                code === locale ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {code}
              <span
                aria-hidden
                className={cn("size-1.5 rounded-full", errorFor(code) ? "bg-destructive" : value?.[code]?.trim() ? "bg-status-success" : "bg-muted-foreground/30")}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/40 p-1">
          {tools.map(({ action, icon: Icon }) => (
            <button
              key={action}
              type="button"
              title={t(action)}
              aria-label={t(action)}
              disabled={preview}
              onClick={() => apply(action)}
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
            >
              <Icon className="size-4" />
            </button>
          ))}
          <div className="ml-auto flex rounded-md border bg-background p-0.5 text-xs font-medium">
            {[false, true].map((on) => (
              <button
                key={String(on)}
                type="button"
                onClick={() => setPreview(on)}
                className={cn("rounded px-2 py-1", preview === on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {on ? t("preview") : t("write")}
              </button>
            ))}
          </div>
        </div>
        {preview ? (
          <div className="min-h-[22rem] p-4">
            {shown ? (
              <div className="legal-prose [&>:first-child]:mt-0">
                <Markdown>{shown}</Markdown>
              </div>
            ) : (
              <p className="type-meta">{t("emptyPreview")}</p>
            )}
          </div>
        ) : (
          <Textarea
            ref={area}
            id={id}
            name={id}
            lang={locale}
            value={text}
            maxLength={maxLength}
            rows={16}
            aria-invalid={messages ? true : undefined}
            placeholder={locale !== "az" && value?.az ? tt("fallback", { text: value.az.slice(0, 80) }) : t("hintPlaceholder")}
            onChange={(event) => onChange({ ...value, [locale]: event.target.value })}
            className="min-h-[22rem] rounded-none border-0 text-sm leading-6 shadow-none focus-visible:ring-0"
          />
        )}
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {messages ? (
            <FieldError>{messages[0]}</FieldError>
          ) : locale !== "az" && !text && value?.az ? (
            <FieldDescription>{tt("fallbackHint")}</FieldDescription>
          ) : (
            hint && <FieldDescription>{hint}</FieldDescription>
          )}
        </div>
        {maxLength && <span className="type-meta shrink-0 tabular-nums">{text.length}/{maxLength}</span>}
      </div>
    </Field>
  );
}
