import { useGetMyAthleteQuery } from '@/api/athlete';
import { LoadError } from '@/components/load-error';
import { ScreenSkeleton } from '@/components/screen-skeleton';
import { m } from '@/paraglide/messages';
import { RecordsView } from '@/views/dashboard/records-view';

export function RecordsPage() {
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
      <title>{m.records()}</title>
      <RecordsView athleteId={athlete.athleteId} />
    </>
  );
}
