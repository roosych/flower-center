import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DeliveryScreen } from "./delivery-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("nav.items"))("delivery") };
}

export default function Page() {
  return <DeliveryScreen />;
}
