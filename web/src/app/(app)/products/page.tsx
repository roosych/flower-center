import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductsScreen } from "./products-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("products") };
}

export default function Page() {
  return <ProductsScreen />;
}
