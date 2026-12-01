import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TagsScreen } from "./tags-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("tags") };
}

export default function Page() {
  return <TagsScreen />;
}
