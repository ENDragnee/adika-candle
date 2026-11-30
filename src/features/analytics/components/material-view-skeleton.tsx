import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import type { MaterialView } from "./material-view-data";

const Rows = (count: number) => Array.from({ length: count }, (_, i) => i);

// Shape-matched placeholder for each material view while the report
// loads (Epic 10: never "Loading…" text).
export function MaterialViewSkeleton({ view }: { view: MaterialView }) {
  if (view === "overview") {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Rows(3).map((index) => (
            <CardSkeleton key={index} />
          ))}
        </div>
      </div>
    );
  }
  if (view === "usage") {
    return (
      <div className="flex flex-col gap-5">
        {Rows(3).map((index) => (
          <div key={index} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-24 w-full" />
          </div>
        ))}
      </div>
    );
  }
  if (view === "flow") {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Rows(3).map((index) => (
            <Skeleton key={index} className="h-48 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }
  if (view === "runway") {
    return (
      <div className="flex flex-col divide-y divide-border">
        {Rows(5).map((index) => (
          <div key={index} className="flex items-center gap-4 py-3">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-2.5 flex-1 rounded-full" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    );
  }
  if (view === "packets" || view === "cartons") {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-60 w-full" />
        <Skeleton className="h-28 w-full max-w-xl" />
      </div>
    );
  }
  return <Skeleton className="h-52 w-full" />;
}
