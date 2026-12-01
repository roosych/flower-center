import Link from "next/link";
import "./globals.css";

export const metadata = { title: "404", robots: { index: false } };

/**
 * An address outside both languages (`/nope.html`; the proxy sends the rest to /az or /ru): which way home, in both.
 * `global-not-found` (experimental flag in next.config): the root layout is under `[locale]`, and a root
 * `app/layout.tsx` + `app/not-found.tsx` made the dev server reload the checkout in a loop.
 */
export default function GlobalNotFound() {
  return (
    <html lang="az">
      <body className="flex min-h-screen items-center justify-center bg-page p-6 font-sans text-ink">
        <div className="flex max-w-md flex-col items-center gap-5 rounded-[2rem] bg-surface px-8 py-12 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" className="size-14" />
          <p className="font-display text-sm font-bold tracking-[0.2em] text-accent">404</p>
          <h1 className="font-display text-2xl font-bold">
            Belə səhifə yoxdur
            <br />
            <span className="text-muted">Такой страницы нет</span>
          </h1>
          <div className="flex gap-3">
            <Link href="/az" className="rounded-2xl bg-primary px-5 py-3 font-bold text-primary-ink hover:bg-primary-hover">
              Ana səhifə
            </Link>
            <Link href="/ru" className="rounded-2xl bg-chip px-5 py-3 font-bold hover:bg-chip-hover">
              На главную
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
