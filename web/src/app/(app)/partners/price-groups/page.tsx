import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PriceGroupsScreen } from "./price-groups-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("partners"))("priceGroups") };
}

export default function Page() {
    return <PriceGroupsScreen />;
}
