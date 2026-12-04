import { ListPageSkeleton } from "@/components/ui/page-skeletons";

// Just the remaining-stock list now — no stat tiles on this dashboard.
export default function Loading() {
  return <ListPageSkeleton />;
}
