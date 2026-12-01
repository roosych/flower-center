"use client";

/* eslint-disable @next/next/no-img-element -- a logo from public/ or the API, already sized; no optimisation needed */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Brand } from "@/lib/api/types";
import { FALLBACK_NAME } from "@/lib/brand-name";
import { cn } from "@/lib/utils";

/** The panel's name (APP_NAME of the API) and the logo uploaded in Settings → Brand. */
export function useBrand() {
  return useQuery({
    queryKey: ["brand"],
    queryFn: async () => (await api<{ data: Brand }>("/brand")).data,
    staleTime: 5 * 60_000,
  });
}

/** The panel's name; the built-in one until the API answers. */
export function useBrandName(): string {
  return useBrand().data?.name ?? FALLBACK_NAME;
}

/** The mark alone (the uploaded icon, else a flower in a circle): where the whole logo does not fit, the collapsed sidebar. */
export function BrandMark({ className }: { className?: string }) {
  const { data } = useBrand();

  return <img src={data?.favicon?.icon ?? "/logo.png"} alt={data?.name ?? FALLBACK_NAME} width={256} height={256} className={cn("size-8 shrink-0 rounded-md object-contain", className)} />;
}

/** The whole logo: the one uploaded in Settings → Brand, otherwise the round mark and the panel's name (APP_NAME). */
export function BrandLogo({ className }: { className?: string }) {
  const { data, isPending } = useBrand();
  // Until the answer the place is kept empty: the built-in mark would flash before an uploaded logo.
  if (isPending) return <span className={cn("block h-10 w-36", className)} />;
  const name = data?.name ?? FALLBACK_NAME;
  if (!data?.logo) {
    return (
      <span className={cn("flex h-10 items-center gap-2", className)}>
        <img src={data?.favicon?.icon ?? "/logo.png"} alt="" width={256} height={256} className="size-9 shrink-0 rounded-md object-contain" />
        <span className="truncate font-semibold">{name}</span>
      </span>
    );
  }

  return <img src={data.logo.url} alt={name} width={data.logo.width} height={data.logo.height} className={cn("h-10 w-auto object-contain", className)} />;
}

/** The name as text (the sign-in page's footer). */
export function BrandName() {
  return <>{useBrandName()}</>;
}
