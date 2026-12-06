import { Skeleton } from "../ui/skeleton";

/** Loading placeholder with the detail page's own boxes, cover included. */
export function DetailSkeleton() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl p-4 pb-8 sm:p-6">
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:grid-rows-[auto_1fr] sm:gap-x-8 sm:gap-y-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <div className="sm:row-span-2">
            <Skeleton className="aspect-[3/4] w-full rounded-lg" />
          </div>
          <div className="min-w-0 space-y-2 sm:space-y-4">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-20 rounded" />
              <Skeleton className="h-3 w-16 rounded" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-6 w-3/4 rounded" />
              <Skeleton className="h-4 w-1/2 rounded" />
            </div>
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2">
            <div className="grid max-w-lg grid-cols-3 gap-x-6 gap-y-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3 w-12 rounded" />
                  <Skeleton className="h-4 w-20 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-6"><DetailBodySkeleton /></div>
      </div>
    </div>
  );
}

/** What stands in for the actions and tags while only the header is known. */
export function DetailBodySkeleton() {
  return (
    <div aria-hidden className="space-y-8">
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-28 rounded-md" />
        <Skeleton className="h-9 w-36 rounded-md" />
        <Skeleton className="h-9 w-24 rounded-md" />
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
