import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StockItemScreen } from "./stock-item-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("stock") };
}

export default async function Page({ params }: PageProps<"/stock/[id]">) {
    const { id } = await params;
    return <StockItemScreen id={id} />;
}
