import { z } from 'zod';

import { SPORT_TYPE } from '../../misc';
import { createWorkoutStepDtoSchema } from './workout.dto';

/** Why a device would not take a workout */
export const workoutExportIssueCodeSchema = z.enum([
  'empty_workout',
  'too_many_steps',
  'invalid_repeat',
  'missing_duration',
  'unsupported_duration',
  'unestimated_duration',
  'missing_target',
  'missing_metric',
  'unsupported_target',
  'invalid_target_range',
  'absolute_heart_rate',
  'mixed_targets',
  'cadence_without_target',
]);
export type WorkoutExportIssueCode = z.infer<
  typeof workoutExportIssueCodeSchema
>;

/** A step as the builder shows it: top level, then inside its repeat block */
export const workoutStepPathSchema = z.object({
  stepIndex: z.number().int().min(0),
  childIndex: z.number().int().min(0).optional(),
});
export type WorkoutStepPath = z.infer<typeof workoutStepPathSchema>;

export const checkWorkoutExportDtoSchema = z.object({
  athleteId: z.number().int().positive(),
  sport: z.enum(SPORT_TYPE),
  steps: z.array(createWorkoutStepDtoSchema),
  /** The saved session being edited, to report a send that already failed */
  eventId: z.number().int().positive().optional(),
});
export type CheckWorkoutExportDto = z.infer<typeof checkWorkoutExportDtoSchema>;

export const workoutExportDeviceSchema = z.object({
  provider: z.enum(['GARMIN', 'SUUNTO', 'COROS', 'WAHOO', 'INTERVALS_ICU']),
  /** not_sent: the session stays in OpenAthlete, which is not a fault */
  status: z.enum(['ready', 'rejected', 'not_sent']),
  issue: z
    .object({
      code: workoutExportIssueCodeSchema,
      step: workoutStepPathSchema.optional(),
    })
    .nullable(),
  /** The last send of the saved session failed; code null: not a content fault */
  lastFailure: z
    .object({ code: workoutExportIssueCodeSchema.nullable() })
    .nullable(),
});
export type WorkoutExportDevice = z.infer<typeof workoutExportDeviceSchema>;

export const checkWorkoutExportResponseSchema = z.object({
  devices: z.array(workoutExportDeviceSchema),
});
export type CheckWorkoutExportResponseDto = z.infer<
  typeof checkWorkoutExportResponseSchema
>;
