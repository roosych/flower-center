import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PagesScreen } from "./pages-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("pages") };
}

export default function Page() {
  return <PagesScreen />;
}
