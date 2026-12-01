import { BrandLogo, BrandName } from "@/components/brand-mark";

/** Pages before the panel (sign in, password reset): the mark and one card on a soft backdrop. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-svh place-items-center bg-[radial-gradient(ellipse_at_top,var(--color-rose-100),transparent_60%),radial-gradient(ellipse_at_bottom,var(--color-emerald-50),transparent_60%)] bg-background p-6 dark:bg-[radial-gradient(ellipse_at_top,color-mix(in_oklch,var(--color-rose-900)_35%,transparent),transparent_60%)]">
      <div className="flex w-full max-w-sm flex-col items-center gap-8">
        <BrandLogo className="h-16" />
        <div className="w-full rounded-2xl border bg-card p-8 shadow-xl shadow-black/5">{children}</div>
        <p className="text-xs text-muted-foreground">
          © <BrandName />
        </p>
      </div>
    </main>
  );
}
