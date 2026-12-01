import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReportsScreen } from "./reports-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("reports") };
}

export default function Page() {
  return <ReportsScreen />;
}
