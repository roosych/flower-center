import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StockDocumentScreen } from "./stock-document-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("stock") };
}

export default async function Page({ params }: PageProps<"/stock/documents/[id]">) {
    const { id } = await params;
    return <StockDocumentScreen id={id} />;
}
