import {
  WORKOUT_DURATION_TYPE,
  WORKOUT_STEP_TYPE,
  WORKOUT_TARGET_TYPE,
} from '@openathlete/shared';
import type {
  NormalizedWorkout,
  NormalizedWorkoutStep,
} from '@openathlete/shared';

import { WorkoutExportError } from '../errors/workout-export.error';

const numberText = (value: number): string =>
  Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));

function duration(step: NormalizedWorkoutStep): string {
  const value = step.durationValue;
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value) ||
    value <= 0
  )
    throw new WorkoutExportError(
      'missing_duration',
      `Intervals.icu requires a positive duration for step ${step.orderIndex + 1}`,
    );
  if (step.durationType === WORKOUT_DURATION_TYPE.TIME) {
    if (!Number.isInteger(value))
      throw new WorkoutExportError(
        'unsupported_duration',
        `Intervals.icu requires whole seconds for step ${step.orderIndex + 1}`,
      );
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const seconds = value % 60;
    return `${hours ? `${hours}h` : ''}${minutes ? `${minutes}m` : ''}${seconds || (!hours && !minutes) ? `${seconds}s` : ''}`;
  }
  if (step.durationType === WORKOUT_DURATION_TYPE.DISTANCE)
    throw new WorkoutExportError(
      'unsupported_duration',
      `Intervals.icu export currently supports timed steps only (step ${step.orderIndex + 1} is distance-based)`,
    );
  throw new WorkoutExportError(
    'unsupported_duration',
    `Intervals.icu cannot represent ${step.durationType} duration on step ${step.orderIndex + 1}`,
  );
}

function range(
  target: NormalizedWorkoutStep['targets'][number],
): [number, number] {
  const low = target.targetMin ?? target.targetValue ?? target.targetMax;
  const high = target.targetMax ?? target.targetValue ?? target.targetMin;
  if (
    low === null ||
    low === undefined ||
    high === null ||
    high === undefined ||
    !Number.isFinite(low) ||
    !Number.isFinite(high) ||
    low <= 0 ||
    high < low
  )
    throw new WorkoutExportError(
      'invalid_target_range',
      'Intervals.icu workout target has no valid positive range',
    );
  return [low, high];
}

function targetText(step: NormalizedWorkoutStep): string[] {
  const targets = step.targets.filter(
    (target) => target.targetType !== WORKOUT_TARGET_TYPE.OPEN,
  );
  const primary = targets.filter((target) =>
    [WORKOUT_TARGET_TYPE.POWER, WORKOUT_TARGET_TYPE.HEARTRATE].includes(
      target.targetType as WORKOUT_TARGET_TYPE,
    ),
  );
  const cadence = targets.filter(
    (target) => target.targetType === WORKOUT_TARGET_TYPE.CADENCE,
  );
  if (
    primary.length > 1 ||
    cadence.length > 1 ||
    targets.length !== primary.length + cadence.length
  )
    throw new WorkoutExportError(
      'unsupported_target',
      `Intervals.icu cannot represent targets on step ${step.orderIndex + 1}`,
    );

  const result: string[] = [];
  for (const target of primary) {
    const [low, high] = range(target);
    if (target.targetType === WORKOUT_TARGET_TYPE.POWER) {
      if (target.metricType && target.metricType !== 'FTP_CYCLING')
        throw new WorkoutExportError(
          'unsupported_target',
          `Intervals.icu cannot represent power reference ${target.metricType}`,
        );
      const percentage = target.metricType === 'FTP_CYCLING';
      result.push(
        percentage
          ? `${numberText(low * 100)}${low === high ? '' : `-${numberText(high * 100)}`}%`
          : `${numberText(low)}${low === high ? '' : `-${numberText(high)}`}w`,
      );
    } else {
      if (target.metricType !== 'HR_MAX')
        throw new WorkoutExportError(
          'absolute_heart_rate',
          'Intervals.icu cannot represent absolute heart-rate targets; use a percentage of HR maximum',
        );
      result.push(
        `${numberText(low * 100)}${low === high ? '' : `-${numberText(high * 100)}`}% HR`,
      );
    }
  }
  for (const target of cadence) {
    const [low, high] = range(target);
    result.push(
      `${numberText(low)}${low === high ? '' : `-${numberText(high)}`}rpm`,
    );
  }
  return result;
}

/** Says which of the flattened steps an error came from */
function atStep<T>(index: number, map: () => T): T {
  try {
    return map();
  } catch (error) {
    if (!(error instanceof WorkoutExportError)) throw error;
    throw new WorkoutExportError(error.code, error.message, {
      stepIndex: index,
    });
  }
}

/** Convert cycling steps to Intervals.icu's documented workout text syntax. */
export function mapToIntervalsDescription(workout: NormalizedWorkout): string {
  if (!workout.steps.length)
    throw new WorkoutExportError(
      'empty_workout',
      'Intervals.icu cannot export an empty workout',
    );
  let targetFamily: 'power' | 'heart-rate' | undefined;
  let powerUnit: 'ftp-percent' | 'watts' | undefined;
  return workout.steps
    .slice()
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((step, index) =>
      atStep(index, () => {
        if (step.stepType === WORKOUT_STEP_TYPE.REPEAT)
          throw new WorkoutExportError(
            'invalid_repeat',
            'Intervals.icu export expects repeats to be expanded before mapping',
          );
        const stepTargets = targetText(step);
        const primary = step.targets.find(
          (target) =>
            target.targetType === WORKOUT_TARGET_TYPE.POWER ||
            target.targetType === WORKOUT_TARGET_TYPE.HEARTRATE,
        );
        if (primary) {
          const family =
            primary.targetType === WORKOUT_TARGET_TYPE.POWER
              ? 'power'
              : 'heart-rate';
          if (targetFamily && targetFamily !== family)
            throw new WorkoutExportError(
              'mixed_targets',
              'Intervals.icu requires one primary target type per workout',
            );
          targetFamily = family;
          if (family === 'power') {
            const unit =
              primary.metricType === 'FTP_CYCLING' ? 'ftp-percent' : 'watts';
            if (powerUnit && powerUnit !== unit)
              throw new WorkoutExportError(
                'mixed_targets',
                'Intervals.icu requires power targets to use one unit per workout',
              );
            powerUnit = unit;
          }
        } else if (
          step.targets.some(
            (target) => target.targetType === WORKOUT_TARGET_TYPE.CADENCE,
          )
        ) {
          throw new WorkoutExportError(
            'cadence_without_target',
            'Intervals.icu requires a power or heart-rate target when cadence is set',
          );
        }
        return `- ${duration(step)}${stepTargets.map((value) => ` ${value}`).join('')}`;
      }),
    )
    .join('\n');
}
