import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CustomersScreen } from "./customers-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("customers") };
}

export default function Page() {
    return <CustomersScreen />;
}
