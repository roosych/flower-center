import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CustomerScreen } from "./customer-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("customers") };
}

export default async function Page({ params }: PageProps<"/customers/[id]">) {
    const { id } = await params;
    return <CustomerScreen id={id} />;
}
