import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PricesScreen } from "./prices-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("prices") };
}

export default function Page() {
  return <PricesScreen />;
}
