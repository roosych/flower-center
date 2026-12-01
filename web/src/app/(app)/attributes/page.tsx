import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AttributesScreen } from "./attributes-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("attributes") };
}

export default function Page() {
  return <AttributesScreen />;
}
