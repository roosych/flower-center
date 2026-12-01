import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RolesScreen } from "./roles-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("roles") };
}

export default function Page() {
  return <RolesScreen />;
}
