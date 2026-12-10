import { useGetMyAthleteQuery } from '@/api/athlete';
import { LoadError } from '@/components/load-error';
import { ScreenSkeleton } from '@/components/screen-skeleton';
import { m } from '@/paraglide/messages';
import { MetricsView } from '@/views/dashboard';

export function MetricsPage() {
  const { data: athlete, isError, refetch } = useGetMyAthleteQuery();

  if (!athlete) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ScreenSkeleton />
    );
  }

  return (
    <>
      <title>{m.metrics()}</title>
      <MetricsView athleteId={athlete.athleteId} />
    </>
  );
}
