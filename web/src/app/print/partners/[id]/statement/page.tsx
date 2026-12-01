import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StatementSheet } from "./statement-sheet";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("partners"))("statement") };
}

/** A partner's reconciliation statement on a page of its own, to print and sign. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <StatementSheet id={Number(id)} />;
}
