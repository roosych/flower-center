import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ZoneScreen } from "./zone-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("delivery") };
}

export default async function Page({ params }: PageProps<"/delivery/zones/[id]">) {
  const { id } = await params;
  return <ZoneScreen id={id} />;
}
