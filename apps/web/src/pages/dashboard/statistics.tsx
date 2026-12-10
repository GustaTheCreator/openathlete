import { useGetMyAthleteQuery } from '@/api/athlete';
import { LoadError } from '@/components/load-error';
import { ScreenSkeleton } from '@/components/screen-skeleton';
import { m } from '@/paraglide/messages';
import { StatisticsView } from '@/views/dashboard/statistics-view';

export function StatisticsPage() {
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
      <title>{m.statistics()}</title>
      <StatisticsView athleteId={athlete.athleteId} />
    </>
  );
}
