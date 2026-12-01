import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrdersScreen } from "./orders-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("orders") };
}

export default function Page() {
    return <OrdersScreen />;
}
