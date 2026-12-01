import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CategoriesScreen } from "./categories-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("categories") };
}

export default function Page() {
  return <CategoriesScreen />;
}
