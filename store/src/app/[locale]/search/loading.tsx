import { ListingSkeleton, Skeleton } from "@/components/skeletons";

/** The search while its results load. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-10 w-72" />
      <ListingSkeleton />
    </div>
  );
}
