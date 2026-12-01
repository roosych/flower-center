import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PartnersScreen } from "./partners-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("partners") };
}

export default function Page() {
    return <PartnersScreen />;
}
