import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FlowerColorsScreen } from "./flower-colors-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("flowerColors") };
}

export default function Page() {
  return <FlowerColorsScreen />;
}
