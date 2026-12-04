import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { CheckWorkoutExportDto } from '@openathlete/shared';

import { WorkoutExportAPI } from './workout-export.api';
import { workoutExportKeys } from './workout-export.keys';

/** Checks the workout being written, once typing pauses; null: nothing to check */
export function useWorkoutExportCheckQuery(dto: CheckWorkoutExportDto | null) {
  const current = dto ? JSON.stringify(dto) : null;
  const [settled, setSettled] = useState(current);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(current), 500);
    return () => clearTimeout(timer);
  }, [current]);
  const query = useQuery({
    queryKey: [workoutExportKeys.check, settled],
    queryFn: () => WorkoutExportAPI.check(JSON.parse(settled!)),
    enabled: !!settled,
    placeholderData: keepPreviousData,
    retry: false,
  });
  // A failed check says nothing: it never gets in the way of saving
  return {
    devices: current && !query.isError ? query.data?.devices : undefined,
    /** The answer is about the steps as they are now, so positions match */
    upToDate: current === settled && !query.isPlaceholderData,
  };
}
