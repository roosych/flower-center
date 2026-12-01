import { cn } from "@/lib/cn";

/** Grey shapes in place of what is still loading, so the page does not jump when it arrives. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block animate-pulse rounded-lg bg-chip-hover", className)} />;
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col sm:rounded-[var(--radius-card)] sm:bg-surface sm:p-2">
      <Skeleton className="aspect-square rounded-2xl sm:rounded-[1.1rem]" />
      <div className="flex flex-col gap-2 px-0.5 pt-2 sm:px-2 sm:pt-3">
        <Skeleton className="h-5 w-14 sm:h-6 sm:w-20" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <Skeleton className="mx-1 mt-3 mb-1 hidden h-11 rounded-2xl sm:block" />
    </div>
  );
}

export function RailSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-8 w-56" />
      <div className="flex gap-2 overflow-hidden sm:gap-3">
        {Array.from({ length: compact ? 3 : 4 }, (_, i) =>
          compact ? (
            <div key={i} className="flex w-[85%] shrink-0 gap-3 rounded-[var(--radius-card)] bg-surface p-2 sm:w-[48%] lg:w-[32%]">
              <Skeleton className="size-36 shrink-0 rounded-[1.1rem]" />
              <div className="flex flex-1 flex-col gap-2 py-1">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-4 w-full" />
              </div>
            </div>
          ) : (
            <div key={i} className="w-[30%] shrink-0 sm:w-[31%] lg:w-[23.5%]">
              <ProductCardSkeleton />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <Skeleton className="h-10 w-32 rounded-full" />
        <Skeleton className="h-10 w-96 max-w-[50%] rounded-full" />
        <Skeleton className="ml-auto h-4 w-20" />
      </div>
      <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

/** The top of a product (photo, name, choices, price). */
export function ProductDetailsSkeleton() {
  return (
    <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:gap-12">
      <Skeleton className="aspect-square rounded-[var(--radius-card)]" />
      <div className="flex flex-col gap-5">
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
        <div className="flex gap-2">
          <Skeleton className="h-11 w-16 rounded-2xl" />
          <Skeleton className="h-11 w-16 rounded-2xl" />
          <Skeleton className="h-11 w-16 rounded-2xl" />
        </div>
        <div className="flex items-center gap-6">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-12 w-40 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/** The cart's lines while the browser reads the saved cart. */
export function CartLinesSkeleton() {
  return (
    <div className="mt-4 flex flex-col gap-4">
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="size-16 shrink-0 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
