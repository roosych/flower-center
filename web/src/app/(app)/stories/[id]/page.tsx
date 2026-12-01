import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StoryScreen } from "./story-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("stories") };
}

export default async function Page({ params }: PageProps<"/stories/[id]">) {
  const { id } = await params;

  return <StoryScreen id={Number(id)} />;
}
