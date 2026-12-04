import type {
  NormalizedWorkout,
  NormalizedWorkoutStep,
} from '@openathlete/shared';

import { mapToIntervalsDescription } from './intervals.mapper';

const step = (
  orderIndex: number,
  durationType: string,
  durationValue: number,
  targets: NormalizedWorkoutStep['targets'] = [],
): NormalizedWorkoutStep =>
  ({
    orderIndex,
    stepType: 'STEADY',
    durationType,
    durationValue,
    targets,
  }) as NormalizedWorkoutStep;

const workout = (steps: NormalizedWorkoutStep[]) =>
  ({ sport: 'CYCLING', steps }) as NormalizedWorkout;

describe('mapToIntervalsDescription', () => {
  it('preserves ordered timed power and cadence targets', () => {
    expect(
      mapToIntervalsDescription(
        workout([
          step(0, 'TIME', 600, [
            {
              targetType: 'POWER',
              targetMin: 0.75,
              targetMax: 0.85,
              metricType: 'FTP_CYCLING',
            },
            { targetType: 'CADENCE', targetMin: 90, targetMax: 100 },
          ]),
          step(1, 'TIME', 90, [
            {
              targetType: 'POWER',
              targetMin: 0.95,
              targetMax: 0.95,
              metricType: 'FTP_CYCLING',
            },
          ]),
        ]),
      ),
    ).toBe('- 10m 75-85% 90-100rpm\n- 1m30s 95%');
  });

  it('maps HR maximum percentage targets', () => {
    expect(
      mapToIntervalsDescription(
        workout([
          step(0, 'TIME', 3600, [
            {
              targetType: 'HEARTRATE',
              targetMin: 0.7,
              targetMax: 0.8,
              metricType: 'HR_MAX',
            },
          ]),
        ]),
      ),
    ).toBe('- 1h 70-80% HR');
  });

  it('keeps small unreferenced power values in watts', () => {
    expect(
      mapToIntervalsDescription(
        workout([
          step(0, 'TIME', 30, [
            { targetType: 'POWER', targetMin: 1, targetMax: 2 },
          ]),
        ]),
      ),
    ).toBe('- 30s 1-2w');
  });

  it('keeps each flattened repetition in the workout sequence', () => {
    const repeated = [0, 1, 2].flatMap((repetition) => [
      step(repetition * 2, 'TIME', 120, [
        {
          targetType: 'POWER',
          targetValue: 1.2,
          targetMin: 1.2,
          targetMax: 1.2,
          metricType: 'FTP_CYCLING',
        },
      ]),
      step(repetition * 2 + 1, 'TIME', 60, [
        {
          targetType: 'POWER',
          targetValue: 0.5,
          targetMin: 0.5,
          targetMax: 0.5,
          metricType: 'FTP_CYCLING',
        },
      ]),
    ]);
    expect(mapToIntervalsDescription(workout(repeated))).toBe(
      Array.from({ length: 3 }, () => '- 2m 120%\n- 1m 50%').join('\n'),
    );
  });

  const zones = [
    {
      trainingZoneId: 1,
      type: 'POWER' as const,
      values: [{ min: 0, max: 150, sports: [] }],
    },
    {
      trainingZoneId: 2,
      type: 'HEARTRATE' as const,
      values: [{ min: 0, max: 133, sports: [] }],
    },
  ];
  const inZone = (orderIndex: number, targetValue: number) =>
    step(orderIndex, 'TIME', 600, [{ targetType: 'ZONE', targetValue }]);
  const atFtp = step(1, 'TIME', 60, [
    {
      targetType: 'POWER',
      targetMin: 1.05,
      targetMax: 1.05,
      metricType: 'FTP_CYCLING',
    },
  ]);

  it('starts a range from 0 just above it', () => {
    expect(
      mapToIntervalsDescription(
        workout([
          step(0, 'TIME', 600, [
            { targetType: 'POWER', targetMin: 0, targetMax: 185 },
            { targetType: 'CADENCE', targetMin: 0, targetMax: 90 },
          ]),
        ]),
      ),
    ).toBe('- 10m 1-185w 10-90rpm');
  });

  it('writes a power zone in watts', () => {
    expect(mapToIntervalsDescription(workout([inZone(0, 1)]), { zones })).toBe(
      '- 10m 1-150w',
    );
  });

  it('keeps one unit when a power zone joins FTP percentages', () => {
    const mixed = workout([inZone(0, 1), atFtp]);
    expect(
      mapToIntervalsDescription(mixed, {
        zones,
        metrics: { FTP_CYCLING: { value: 250 } },
      }),
    ).toBe('- 10m 1-60%\n- 1m 105%');
    expect(() => mapToIntervalsDescription(mixed, { zones })).toThrow(
      'FTP_CYCLING',
    );
  });

  it('writes a heart-rate zone as a share of HR maximum', () => {
    const ride = workout([inZone(0, 2)]);
    expect(
      mapToIntervalsDescription(ride, {
        zones,
        metrics: { HR_MAX: { value: 190 } },
      }),
    ).toBe('- 10m 1-70% HR');
    expect(() => mapToIntervalsDescription(ride, { zones })).toThrow('HR_MAX');
  });

  it('rejects durations or targets that would change meaning', () => {
    expect(() =>
      mapToIntervalsDescription(workout([step(0, 'DISTANCE', 1000)])),
    ).toThrow('timed steps only');
    expect(() =>
      mapToIntervalsDescription(
        workout([
          step(0, 'TIME', 600, [
            {
              targetType: 'POWER',
              targetMin: 0.8,
              targetMax: 0.9,
              metricType: 'CRITICAL_POWER_CYCLING',
            },
          ]),
        ]),
      ),
    ).toThrow('power reference');
    expect(() =>
      mapToIntervalsDescription(
        workout([
          step(0, 'TIME', 600, [
            { targetType: 'HEARTRATE', targetMin: 120, targetMax: 130 },
          ]),
        ]),
      ),
    ).toThrow('absolute heart-rate targets');
    expect(() =>
      mapToIntervalsDescription(
        workout([
          step(0, 'TIME', 600, [{ targetType: 'POWER', targetValue: 200 }]),
          step(1, 'TIME', 600, [
            {
              targetType: 'HEARTRATE',
              targetMin: 0.7,
              targetMax: 0.8,
              metricType: 'HR_MAX',
            },
          ]),
        ]),
      ),
    ).toThrow('one primary target type');
  });
});
