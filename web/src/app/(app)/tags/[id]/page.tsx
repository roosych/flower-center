import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TagScreen } from "./tag-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("tags") };
}

export default async function Page({ params }: PageProps<"/tags/[id]">) {
  const { id } = await params;
  return <TagScreen id={id} />;
}
