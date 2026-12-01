import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewStockDocumentScreen } from "./new-stock-document-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("stock") };
}

export default function Page() {
    return <NewStockDocumentScreen />;
}
