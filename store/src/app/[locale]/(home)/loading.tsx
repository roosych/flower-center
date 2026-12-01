import { RailSkeleton, Skeleton } from "@/components/skeletons";

/** The front page while it loads: the stories and two rows. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-12">
      <div className="flex gap-3 overflow-hidden py-1">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-36 w-[6.75rem] shrink-0 rounded-2xl sm:h-52 sm:w-[9.5rem] sm:rounded-[1.25rem]" />
        ))}
      </div>
      <RailSkeleton />
      <RailSkeleton />
    </div>
  );
}
