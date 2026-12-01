import type { Metadata } from "next";
import { Geist_Mono, Nunito_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Providers } from "@/components/providers";
import { getBrand } from "@/lib/brand";
import { cn } from "@/lib/utils";
import "./globals.css";

// latin-ext for Azerbaijani (ə, ğ, ş…), cyrillic for Russian.
const nunitoSans = Nunito_Sans({
    subsets: ["latin", "latin-ext", "cyrillic"],
    variable: "--font-sans",
});
const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});

/** The tab's title: "Settings · <APP_NAME>", the name from the API's config. */
export async function generateMetadata(): Promise<Metadata> {
    const { name, favicon } = await getBrand();

    return {
        title: { default: name, template: `%s · ${name}` },
        // The admin panel is never indexed; the storefront is what search engines see.
        robots: { index: false, follow: false },
        // The icon uploaded in Settings → Brand, else the neutral one in public/.
        icons: {
            icon: [
                favicon ? { url: favicon.small, type: "image/png", sizes: "48x48" } : { url: "/favicon.ico", sizes: "48x48" },
                { url: favicon?.icon ?? "/icon.png", type: "image/png", sizes: "192x192" },
            ],
            apple: { url: favicon?.apple ?? "/apple-icon.png", sizes: "180x180" },
        },
    };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
    const locale = await getLocale();

    return (
        <html
            lang={locale}
            suppressHydrationWarning
            className={cn(
                "h-full antialiased font-sans",
                geistMono.variable,
                nunitoSans.variable,
            )}
        >
            <body className="flex min-h-full flex-col" suppressHydrationWarning>
                <NextIntlClientProvider>
                    <Providers>{children}</Providers>
                </NextIntlClientProvider>
            </body>
        </html>
    );
}
