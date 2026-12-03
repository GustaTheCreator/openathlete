import type { NormalizedWorkout } from '@openathlete/shared';

export type Provider =
  'garmin' | 'suunto' | 'coros' | 'wahoo' | 'intervals_icu';

export interface UpsertPlannedWorkoutInput {
  athleteId: number;
  workoutId: number;
  date: string; // YYYY-MM-DD (UTC-date only)
  normalized: NormalizedWorkout;
  previousExternalId?: string;
  previousScheduleId?: string;
}

export interface UpsertPlannedWorkoutResult {
  externalId: string;
  scheduleId?: string;
}

export interface DeletePlannedWorkoutInput {
  athleteId: number;
  workoutId?: number;
  externalId?: string | null;
  scheduleId?: string | null;
  date?: string; // YYYY-MM-DD
}

export interface ProviderAdapter {
  getProvider(): Provider;
  /** Whether the provider takes this workout at all, such as its sport */
  canExport?(normalized: NormalizedWorkout): boolean;
  upsertPlannedWorkout(
    input: UpsertPlannedWorkoutInput,
  ): Promise<UpsertPlannedWorkoutResult>;
  deletePlannedWorkout?(input: DeletePlannedWorkoutInput): Promise<void>;
}
