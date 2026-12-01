import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageScreen } from "./page-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("pages") };
}

export default async function Page({ params }: PageProps<"/pages/[id]">) {
  const { id } = await params;

  return <PageScreen id={id} />;
}
