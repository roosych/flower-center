import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrderScreen } from "./order-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("orders") };
}

export default async function Page({ params }: PageProps<"/orders/[id]">) {
    const { id } = await params;
    return <OrderScreen id={id} />;
}
