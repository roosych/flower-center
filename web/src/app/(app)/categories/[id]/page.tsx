import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CategoryScreen } from "./category-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("categories") };
}

export default async function Page({ params }: PageProps<"/categories/[id]">) {
  const { id } = await params;
  return <CategoryScreen id={id} />;
}
