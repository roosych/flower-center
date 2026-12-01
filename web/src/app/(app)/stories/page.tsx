import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StoriesScreen } from "./stories-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("stories") };
}

export default function Page() {
  return <StoriesScreen />;
}
