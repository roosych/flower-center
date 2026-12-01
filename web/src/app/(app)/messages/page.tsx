import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MessagesScreen } from "./messages-screen";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getTranslations("nav.items"))("messages") };
}

export default function Page() {
    return <MessagesScreen />;
}
