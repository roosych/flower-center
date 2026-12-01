import { ProductDetailsSkeleton, RailSkeleton, Skeleton } from "@/components/skeletons";

/** A product page while it loads. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-8">
      <Skeleton className="h-4 w-60" />
      <div className="rounded-[2rem] bg-surface p-5 sm:p-10">
        <ProductDetailsSkeleton />
      </div>
      <RailSkeleton compact />
    </div>
  );
}
