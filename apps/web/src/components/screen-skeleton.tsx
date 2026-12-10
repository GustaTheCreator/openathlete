import { Skeleton } from '@/components/ui/skeleton';
import { m } from '@/paraglide/messages';

/** Stands in for a screen while its code or first data arrives */
export function ScreenSkeleton() {
  return (
    <div
      role="status"
      aria-label={m.loading()}
      className="w-full space-y-3 p-4"
    >
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
