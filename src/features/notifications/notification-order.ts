// Latest-first ordering for the notification center. Times are ISO
// strings or epoch ms; a missing time sorts last. Client-safe.
export function CompareLatestFirst(
  a: string | number | null,
  b: string | number | null,
): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return new Date(b).getTime() - new Date(a).getTime();
}
