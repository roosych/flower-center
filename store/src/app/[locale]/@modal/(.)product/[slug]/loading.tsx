import { ProductDetailsSkeleton, RailSkeleton } from "@/components/skeletons";

/** The product window (the layout's) opens at once with grey shapes, then fills in. */
export default function Loading() {
  return (
    <>
      <div className="rounded-[2rem] bg-surface p-5 pt-16 sm:p-10">
        <ProductDetailsSkeleton />
      </div>
      <div className="px-4 sm:px-8">
        <RailSkeleton compact />
      </div>
    </>
  );
}
