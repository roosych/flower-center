import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PaymentMethodsScreen } from "./payment-methods-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("payments") };
}

export default function Page() {
    return <PaymentMethodsScreen />;
}
