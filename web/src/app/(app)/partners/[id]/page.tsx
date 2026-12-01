import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PartnerScreen } from "./partner-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("partners") };
}

export default async function Page({ params }: PageProps<"/partners/[id]">) {
    const { id } = await params;
    return <PartnerScreen id={id} />;
}
