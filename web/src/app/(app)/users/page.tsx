import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UsersScreen } from "./users-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("users") };
}

export default function Page() {
  return <UsersScreen />;
}
