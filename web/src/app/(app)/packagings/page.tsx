import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PackagingsScreen } from "./packagings-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("packagings") };
}

export default function Page() {
  return <PackagingsScreen />;
}
