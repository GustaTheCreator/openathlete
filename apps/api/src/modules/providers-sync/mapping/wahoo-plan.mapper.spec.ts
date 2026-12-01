import { SportType } from '@openathlete/database';
import {
  WORKOUT_DURATION_TYPE,
  WORKOUT_STEP_TYPE,
  WORKOUT_TARGET_TYPE,
} from '@openathlete/shared';
import type { WorkoutDto } from '@openathlete/shared';

import { mapWorkoutDtoToWahooPlan } from './wahoo-plan.mapper';

const step = (orderIndex: number, extra: object = {}) => ({
  orderIndex,
  stepType: WORKOUT_STEP_TYPE.STEADY,
  durationType: WORKOUT_DURATION_TYPE.TIME,
  durationValue: 60,
  targets: [
    {
      targetType: WORKOUT_TARGET_TYPE.POWER,
      targetMin: 100,
      targetMax: 100,
    },
  ],
  ...extra,
});

describe('mapWorkoutDtoToWahooPlan', () => {
  it('uses Wahoo repeat count as iterations after the first', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        {
          ...step(0, {
            stepType: WORKOUT_STEP_TYPE.REPEAT,
            durationType: WORKOUT_DURATION_TYPE.OPEN,
            durationValue: null,
          }),
          repeatBlock: {
            repetitions: 4,
            childSteps: [
              step(0),
              step(1, { stepType: WORKOUT_STEP_TYPE.INTERVAL_REST }),
            ],
          },
        },
      ],
    } as WorkoutDto;
    const plan = mapWorkoutDtoToWahooPlan(
      dto,
      SportType.CYCLING,
      'Intervals',
      false,
    );
    expect(plan.intervals[0]).toMatchObject({
      exit_trigger_type: 'repeat',
      exit_trigger_value: 3,
      intervals: [
        { exit_trigger_type: 'time', exit_trigger_value: 60 },
        { intensity_type: 'recover' },
      ],
    });
  });

  it('always supplies a nonempty description and preserves trimmed instructions', () => {
    const dto = { eventTrainingId: 1, steps: [step(0)] } as WorkoutDto;
    expect(
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, ' Ride ', false).header
        .description,
    ).toBe('Ride');
    expect(
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false).header
        .description,
    ).toBe('OpenAthlete workout');
    expect(
      mapWorkoutDtoToWahooPlan(
        dto,
        SportType.CYCLING,
        null,
        false,
        {},
        '  Coach notes  ',
      ).header.description,
    ).toBe('Coach notes');
    expect(
      mapWorkoutDtoToWahooPlan(
        dto,
        SportType.CYCLING,
        null,
        false,
        {},
        'x'.repeat(5001),
      ).header.description,
    ).toHaveLength(5000);
  });

  it('resolves percentage power against the athlete FTP', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [
            {
              targetType: WORKOUT_TARGET_TYPE.POWER,
              targetMin: 0.8,
              targetMax: 0.9,
              metricType: 'FTP_CYCLING',
            },
          ],
        }),
      ],
    } as WorkoutDto;
    const plan = mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false, {
      metrics: { FTP_CYCLING: { value: 250 } },
    });
    expect(plan.intervals[0].targets).toEqual([
      { type: 'watts', low: 200, high: 225 },
    ]);
  });

  it('rejects durations Wahoo cannot trigger on', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          durationType: WORKOUT_DURATION_TYPE.CALORIES,
          durationValue: 30,
        }),
      ],
    } as WorkoutDto;
    expect(() =>
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false),
    ).toThrow(/cannot represent CALORIES duration/);
  });

  it.each([
    ['POWER', 185, { type: 'watts', low: 1, high: 185 }],
    ['HEARTRATE', 120, { type: 'hr', low: 30, high: 120 }],
  ] as const)('maps a %s zone that starts at 0', (type, max, expected) => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [{ targetType: WORKOUT_TARGET_TYPE.ZONE, targetValue: 16 }],
        }),
      ],
    } as WorkoutDto;
    const plan = mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false, {
      zones: [
        { trainingZoneId: 16, type, values: [{ min: 0, max, sports: [] }] },
      ],
    });
    expect(plan.intervals[0].targets).toEqual([expected]);
  });

  it('maps an explicit power range that starts at 0', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [
            {
              targetType: WORKOUT_TARGET_TYPE.POWER,
              targetMin: 0,
              targetMax: 185,
            },
          ],
        }),
      ],
    } as WorkoutDto;
    expect(
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false).intervals[0]
        .targets,
    ).toEqual([{ type: 'watts', low: 1, high: 185 }]);
  });

  it('still rejects a zone from 0 to 0', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [{ targetType: WORKOUT_TARGET_TYPE.ZONE, targetValue: 16 }],
        }),
      ],
    } as WorkoutDto;
    expect(() =>
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false, {
        zones: [
          {
            trainingZoneId: 16,
            type: 'POWER',
            values: [{ min: 0, max: 0, sports: [] }],
          },
        ],
      }),
    ).toThrow(/cannot represent workout target ZONE/);
  });

  it('rejects unresolved zones instead of silently dropping the target', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [{ targetType: WORKOUT_TARGET_TYPE.ZONE, targetValue: 99 }],
        }),
      ],
    } as WorkoutDto;
    expect(() =>
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false),
    ).toThrow(/cannot represent workout target ZONE/);
  });

  it('ignores OPEN markers while preserving all explicit supported targets', () => {
    const openThenPower = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [
            { targetType: WORKOUT_TARGET_TYPE.OPEN },
            {
              targetType: WORKOUT_TARGET_TYPE.POWER,
              targetMin: 100,
              targetMax: 100,
            },
          ],
        }),
      ],
    } as WorkoutDto;
    expect(
      mapWorkoutDtoToWahooPlan(openThenPower, SportType.CYCLING, null, false)
        .intervals[0].targets,
    ).toEqual([{ type: 'watts', low: 100, high: 100 }]);

    const powerAndCadence = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [
            {
              targetType: WORKOUT_TARGET_TYPE.POWER,
              targetMin: 100,
              targetMax: 100,
            },
            {
              targetType: WORKOUT_TARGET_TYPE.CADENCE,
              targetMin: 80,
              targetMax: 90,
            },
          ],
        }),
      ],
    } as WorkoutDto;
    expect(
      mapWorkoutDtoToWahooPlan(powerAndCadence, SportType.CYCLING, null, false)
        .intervals[0].targets,
    ).toEqual([
      { type: 'watts', low: 100, high: 100 },
      { type: 'rpm', low: 80, high: 90 },
    ]);
  });

  it('rejects an unresolved explicit target even when another target is supported', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [
        step(0, {
          targets: [
            {
              targetType: WORKOUT_TARGET_TYPE.POWER,
              targetMin: 100,
              targetMax: 100,
            },
            { targetType: WORKOUT_TARGET_TYPE.ZONE, targetValue: 99 },
          ],
        }),
      ],
    } as WorkoutDto;
    expect(() =>
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false),
    ).toThrow(/cannot represent workout target ZONE/);
  });

  it('rejects open intervals without explicit targets, including repeat children', () => {
    const dto = {
      eventTrainingId: 1,
      steps: [step(0, { targets: [{ targetType: WORKOUT_TARGET_TYPE.OPEN }] })],
    } as WorkoutDto;
    expect(() =>
      mapWorkoutDtoToWahooPlan(dto, SportType.CYCLING, null, false),
    ).toThrow(/requires an explicit .* target for each interval/);

    const repeated = {
      eventTrainingId: 1,
      steps: [
        {
          ...step(0, {
            stepType: WORKOUT_STEP_TYPE.REPEAT,
            durationType: WORKOUT_DURATION_TYPE.OPEN,
            durationValue: null,
          }),
          repeatBlock: {
            repetitions: 2,
            childSteps: [
              step(0, { targets: [{ targetType: WORKOUT_TARGET_TYPE.OPEN }] }),
            ],
          },
        },
      ],
    } as WorkoutDto;
    expect(() =>
      mapWorkoutDtoToWahooPlan(repeated, SportType.CYCLING, null, false),
    ).toThrow(/requires an explicit .* target for each interval/);
  });
});
