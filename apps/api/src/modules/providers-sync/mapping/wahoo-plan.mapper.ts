import { SportType } from '@openathlete/database';
import type {
  WorkoutDto,
  WorkoutStepDto,
  WorkoutStepPath,
} from '@openathlete/shared';
import {
  WORKOUT_DURATION_TYPE,
  WORKOUT_STEP_TYPE,
  WORKOUT_TARGET_TYPE,
} from '@openathlete/shared';

import { WorkoutExportError } from '../errors/workout-export.error';
import type { SuuntoGuideContext } from './suunto-guide.mapper';
import { mapTargetToSuunto } from './suunto-guide.mapper';

export interface WahooPlanTarget {
  type: 'watts' | 'hr' | 'rpm' | 'speed';
  low: number;
  high: number;
}

export interface WahooPlanInterval {
  name?: string;
  exit_trigger_type: 'time' | 'distance' | 'repeat';
  exit_trigger_value: number;
  intensity_type: 'wu' | 'cd' | 'active' | 'recover';
  targets?: WahooPlanTarget[];
  intervals?: WahooPlanInterval[];
}

export interface WahooPlan {
  header: {
    name: string;
    description: string;
    version: '1.0.0';
    workout_type_family: 0;
    workout_type_location: 0 | 1;
  };
  intervals: WahooPlanInterval[];
}

const byOrder = (a: WorkoutStepDto, b: WorkoutStepDto) =>
  a.orderIndex - b.orderIndex;
const positive = (value: number | null | undefined) =>
  value !== null && value !== undefined && Number.isFinite(value) && value > 0;

function intensityType(
  step: WorkoutStepDto,
): WahooPlanInterval['intensity_type'] {
  switch (step.stepType) {
    case WORKOUT_STEP_TYPE.WARMUP:
      return 'wu';
    case WORKOUT_STEP_TYPE.COOLDOWN:
      return 'cd';
    case WORKOUT_STEP_TYPE.INTERVAL_REST:
      return 'recover';
    default:
      return 'active';
  }
}

function mapTarget(
  step: WorkoutStepDto,
  sport: SportType,
  context: SuuntoGuideContext,
  path: WorkoutStepPath,
): WahooPlanTarget[] {
  return (step.targets ?? [])
    .filter((source) => source.targetType !== WORKOUT_TARGET_TYPE.OPEN)
    .flatMap<WahooPlanTarget>((source) => {
      const mapped = mapTargetToSuunto(source, sport, context).field;
      if (!mapped) {
        const unknownMetric =
          source.metricType &&
          context.metrics?.[source.metricType] === undefined;
        throw new WorkoutExportError(
          unknownMetric ? 'missing_metric' : 'unsupported_target',
          `Wahoo cannot represent workout target ${source.targetType}${source.metricType ? ` (${source.metricType})` : ''}`,
          path,
        );
      }
      const values = mapped as { value?: number; min?: number; max?: number };
      const low = values.min ?? values.value ?? values.max;
      const high = values.max ?? values.value ?? values.min;
      if (
        low === undefined ||
        high === undefined ||
        !Number.isFinite(low) ||
        !Number.isFinite(high) ||
        low < 0 ||
        high < low
      ) {
        throw new WorkoutExportError(
          'invalid_target_range',
          `Wahoo target ${mapped.type} has no valid absolute range`,
          path,
        );
      }
      switch (mapped.type) {
        case 'targetPower':
          return [
            {
              type: 'watts' as const,
              low: Math.round(low),
              high: Math.round(high),
            },
          ];
        case 'targetHeartRate':
          return [
            {
              type: 'hr' as const,
              low: Math.round(low),
              high: Math.round(high),
            },
          ];
        case 'targetCadence':
          return [
            {
              type: 'rpm' as const,
              low: Math.round(low * 60),
              high: Math.round(high * 60),
            },
          ];
        case 'targetSpeed':
          return [{ type: 'speed' as const, low, high }];
        default:
          throw new WorkoutExportError(
            'unsupported_target',
            `Wahoo cannot represent ${mapped.type} targets on a cycling workout`,
            path,
          );
      }
    });
}

function mapStep(
  step: WorkoutStepDto,
  sport: SportType,
  context: SuuntoGuideContext,
  path: WorkoutStepPath,
): WahooPlanInterval {
  const value = step.durationValue;
  if (value === null || value === undefined || !positive(value))
    throw new WorkoutExportError(
      'missing_duration',
      `Wahoo requires a positive duration for step ${step.orderIndex + 1}`,
      path,
    );
  let exit_trigger_type: 'time' | 'distance';
  if (step.durationType === WORKOUT_DURATION_TYPE.TIME)
    exit_trigger_type = 'time';
  else if (step.durationType === WORKOUT_DURATION_TYPE.DISTANCE)
    exit_trigger_type = 'distance';
  else
    throw new WorkoutExportError(
      'unsupported_duration',
      `Wahoo cannot represent ${step.durationType} duration on step ${step.orderIndex + 1}`,
      path,
    );

  const duration = Math.round(value);
  if (duration <= 0)
    throw new WorkoutExportError(
      'missing_duration',
      `Wahoo step ${step.orderIndex + 1} duration rounds to zero`,
      path,
    );
  const description = [step.name?.trim(), step.notes?.trim()]
    .filter(Boolean)
    .join(' — ')
    .slice(0, 64);
  const targets = mapTarget(step, sport, context, path);
  if (!targets.length)
    throw new WorkoutExportError(
      'missing_target',
      'Wahoo requires an explicit power, heart-rate, cadence or speed target for each interval',
      path,
    );
  return {
    ...(description && { name: description }),
    exit_trigger_type,
    exit_trigger_value: duration,
    intensity_type: intensityType(step),
    targets,
  };
}

/** Convert an OpenAthlete structured workout to Wahoo's plan JSON. */
export function mapWorkoutDtoToWahooPlan(
  workout: WorkoutDto,
  sport: SportType,
  title: string | null,
  indoor: boolean,
  context: SuuntoGuideContext = {},
  description?: string | null,
): WahooPlan {
  const intervals: WahooPlanInterval[] = [];
  const ordered = [...(workout.steps ?? [])].sort(byOrder);
  for (const [stepIndex, step] of ordered.entries()) {
    if (step.stepType !== WORKOUT_STEP_TYPE.REPEAT) {
      intervals.push(mapStep(step, sport, context, { stepIndex }));
      continue;
    }
    const children = [...(step.repeatBlock?.childSteps ?? [])].sort(byOrder);
    const repetitions = step.repeatBlock?.repetitions;
    if (
      !children.length ||
      !Number.isInteger(repetitions) ||
      !repetitions ||
      repetitions < 1
    ) {
      throw new WorkoutExportError(
        'invalid_repeat',
        `Wahoo repeat step ${step.orderIndex + 1} has no valid repetitions or child steps`,
        { stepIndex },
      );
    }
    intervals.push({
      exit_trigger_type: 'repeat',
      // Wahoo's repeat value means additional iterations after the first.
      exit_trigger_value: repetitions - 1,
      intensity_type: 'active',
      intervals: children.map((child, childIndex) =>
        mapStep(child, sport, context, { stepIndex, childIndex }),
      ),
    });
  }
  if (!intervals.length)
    throw new WorkoutExportError(
      'empty_workout',
      'Wahoo cannot export an empty workout',
    );
  return {
    header: {
      name: (title?.trim() || 'OpenAthlete workout').slice(0, 100),
      description: (
        description?.trim() ||
        title?.trim() ||
        'OpenAthlete workout'
      ).slice(0, 5000),
      version: '1.0.0',
      workout_type_family: 0,
      workout_type_location: indoor ? 0 : 1,
    },
    intervals,
  };
}
