import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InvoiceSheet } from "./invoice-sheet";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("invoice"))("title") };
}

/** A delivery note on a page of its own, without the panel around it: opened in a new tab to print. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <InvoiceSheet id={Number(id)} />;
}
