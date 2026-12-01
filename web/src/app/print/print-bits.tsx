"use client";

import { PrinterIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/** Money on a document: always with qəpik, "1 250,00". */
export const amount = (qepik: number) => (qepik / 100).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ /g, " ");

/** `?print=1`: opens the print dialog once the document is drawn (the button that opened the tab asked to print). */
export function usePrintOnLoad(ready: boolean) {
    const params = useSearchParams();
    const printed = useRef(false);
    useEffect(() => {
        if (ready && params.get("print") === "1" && !printed.current) {
            printed.current = true;
            // Let the fonts settle before the dialog freezes the page.
            setTimeout(() => window.print(), 300);
        }
    }, [ready, params]);
}

/** The bar above a document, not printed: its title, its language (AZ | RU, in the address) and Print. */
export function PrintToolbar({ title, locale }: { title: string; locale: "az" | "ru" }) {
    const t = useTranslations("invoice");
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();

    return (
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b bg-background px-4 py-2.5 print:hidden">
            <style>{"@page { size: A4; margin: 14mm; }"}</style>
            <span className="text-sm font-medium">{title}</span>
            <div className="flex items-center gap-2">
                <span className="type-meta">{t("language")}</span>
                <ToggleGroup
                    value={[locale]}
                    onValueChange={(next) => {
                        if (!next[0]) return;
                        const query = new URLSearchParams(params.toString());
                        query.set("locale", next[0]);
                        query.delete("print");
                        router.replace(`${pathname}?${query.toString()}`);
                    }}
                    variant="outline"
                    size="sm"
                >
                    <ToggleGroupItem value="az">AZ</ToggleGroupItem>
                    <ToggleGroupItem value="ru">RU</ToggleGroupItem>
                </ToggleGroup>
                <Button size="sm" onClick={() => window.print()}>
                    <PrinterIcon /> {t("print")}
                </Button>
            </div>
        </div>
    );
}

/** The A4 sheet itself: a page on screen, the whole paper when printed. */
export function Sheet({ children }: { children: React.ReactNode }) {
    return (
        <article className="mx-auto my-6 w-full max-w-[210mm] bg-white p-[14mm] text-[12px] leading-snug text-black shadow-sm print:m-0 print:max-w-none print:p-0 print:shadow-none">
            {children}
        </article>
    );
}

/** Two signature lines with their captions. */
export function Signatures({ left, right, caption, stamp }: { left: string; right: string; caption: string; stamp?: string }) {
    return (
        <footer className="mt-12 grid grid-cols-2 gap-10 break-inside-avoid">
            {[left, right].map((who) => (
                <div key={who} className="flex flex-col gap-1">
                    <span>{who}:</span>
                    <span className="mt-6 border-b border-black" />
                    <span className="flex justify-between text-[10px] text-neutral-600">
                        <span>{caption}</span>
                        {stamp && <span>{stamp}</span>}
                    </span>
                </div>
            ))}
        </footer>
    );
}
