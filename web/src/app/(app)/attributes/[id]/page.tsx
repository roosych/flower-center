import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AttributeScreen } from "./attribute-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("attributes") };
}

export default async function Page({ params }: PageProps<"/attributes/[id]">) {
  const { id } = await params;
  return <AttributeScreen id={id} />;
}
