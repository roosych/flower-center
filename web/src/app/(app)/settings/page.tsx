import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SettingsScreen } from "./settings-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("settings") };
}

export default function Page() {
  return <SettingsScreen />;
}
