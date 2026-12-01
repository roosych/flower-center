import { ListingSkeleton, Skeleton } from "@/components/skeletons";

/** A list (all products or a category) while it loads. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-10 w-72" />
      <ListingSkeleton />
    </div>
  );
}
