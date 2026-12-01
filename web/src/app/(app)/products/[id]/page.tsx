import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductScreen } from "./product-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("products") };
}

export default async function Page({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  return <ProductScreen id={id} />;
}
