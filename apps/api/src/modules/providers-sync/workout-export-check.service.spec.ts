import { ForbiddenException } from '@nestjs/common';

import {
  SPORT_TYPE,
  TRAINING_ZONE_TYPE,
  WORKOUT_DURATION_TYPE,
  WORKOUT_STEP_TYPE,
  WORKOUT_TARGET_TYPE,
} from '@openathlete/shared';
import type { CreateWorkoutStepDto } from '@openathlete/shared';

import { CorosAdapter } from './adapters/coros.adapter';
import { GarminAdapter } from './adapters/garmin.adapter';
import { IntervalsAdapter } from './adapters/intervals.adapter';
import { SuuntoAdapter } from './adapters/suunto.adapter';
import { WahooAdapter } from './adapters/wahoo.adapter';
import { ProviderExportService } from './export.service';
import { WorkoutExportCheckService } from './workout-export-check.service';

jest.mock('../core/helpers/activity-file-parser.service', () => ({
  ActivityFileParserService: class {},
}));
jest.mock('./providers/wahoo.provider.service', () => ({
  WahooProviderService: class {},
}));
jest.mock('./providers/garmin.provider.service', () => ({
  GarminProviderService: class {},
}));
jest.mock('./providers/coros.provider.service', () => ({
  CorosProviderService: class {},
}));
jest.mock('./providers/suunto.provider.service', () => ({
  SuuntoProviderService: class {},
}));
jest.mock('./providers/intervals-oauth.service', () => ({
  IntervalsOAuthService: class {},
}));
jest.mock('./adapters', () => ({}));
jest.mock('../auth', () => ({ CaslAbilityFactory: class {} }));

const power = (min: number, max: number, metricType?: string) => ({
  targetType: WORKOUT_TARGET_TYPE.POWER,
  targetMin: min,
  targetMax: max,
  ...(metricType && { metricType }),
});

const step = (
  patch: Partial<CreateWorkoutStepDto> = {},
): CreateWorkoutStepDto => ({
  stepType: WORKOUT_STEP_TYPE.STEADY,
  durationType: WORKOUT_DURATION_TYPE.TIME,
  durationValue: 600,
  targets: [power(150, 200)],
  ...patch,
});

const repeat = (childSteps: CreateWorkoutStepDto[]): CreateWorkoutStepDto => ({
  stepType: WORKOUT_STEP_TYPE.REPEAT,
  targets: [],
  repeatBlock: { repetitions: 3, childSteps },
});

/** A check must not reach any provider */
const untouchable = new Proxy(
  {},
  {
    get: (_, key) => {
      throw new Error(`provider called: ${String(key)}`);
    },
  },
) as never;

function setup({
  providers = ['INTERVALS_ICU', 'WAHOO'],
  zones = [] as unknown[],
  allowed = true,
  failures = [] as { provider: string; errorCode: string | null }[],
} = {}) {
  const prisma = {
    athlete: { findUnique: jest.fn().mockResolvedValue({ athleteId: 9 }) },
    providerAccount: {
      findMany: jest
        .fn()
        .mockResolvedValue(providers.map((provider) => ({ provider }))),
    },
    athleteMetric: { findMany: jest.fn().mockResolvedValue([]) },
    trainingZone: { findMany: jest.fn().mockResolvedValue(zones) },
    workout: { findFirst: jest.fn().mockResolvedValue({ workoutId: 12 }) },
    providerWorkoutExport: { findMany: jest.fn().mockResolvedValue(failures) },
  };
  const db = prisma as never;
  const exportService = new ProviderExportService(
    db,
    new GarminAdapter(db, untouchable),
    new SuuntoAdapter(db, untouchable),
    new CorosAdapter(db, untouchable),
    new WahooAdapter(db, untouchable),
    new IntervalsAdapter(db, untouchable),
    {} as never,
    {} as never,
  );
  const abilities = {
    getFor: jest.fn().mockResolvedValue({ can: () => allowed }),
  };
  const service = new WorkoutExportCheckService(
    prisma as never,
    abilities as never,
    exportService,
  );
  const check = async (
    steps: CreateWorkoutStepDto[],
    sport = SPORT_TYPE.CYCLING,
    eventId?: number,
  ) => {
    const { devices } = await service.check({} as never, {
      athleteId: 9,
      sport,
      steps,
      eventId,
    });
    return Object.fromEntries(
      devices.map((device) => [device.provider, device]),
    );
  };
  return { check, prisma };
}

describe('WorkoutExportCheckService', () => {
  it('accepts a timed ride with a watts target', async () => {
    const result = await setup().check([step()]);
    expect(result.WAHOO).toMatchObject({ status: 'ready', issue: null });
    expect(result.INTERVALS_ICU).toMatchObject({ status: 'ready' });
  });

  it.each(['GARMIN', 'SUUNTO', 'COROS', 'WAHOO'])(
    'checks a ride for %s without calling the provider',
    async (provider) => {
      const result = await setup({ providers: [provider] }).check([step()]);
      expect(result[provider]).toMatchObject({ status: 'ready', issue: null });
    },
  );

  const zoneStep = () =>
    step({
      targets: [{ targetType: WORKOUT_TARGET_TYPE.ZONE, targetValue: 7 }],
    });
  const firstZone = {
    trainingZoneId: 7,
    type: TRAINING_ZONE_TYPE.POWER,
    values: [{ min: 0, max: 185, sports: [] }],
  };

  it.each(['GARMIN', 'SUUNTO', 'COROS', 'WAHOO'])(
    'accepts a 0-185 W first zone for %s',
    async (provider) => {
      const { check } = setup({ providers: [provider], zones: [firstZone] });
      const result = await check([zoneStep()]);
      expect(result[provider]).toMatchObject({ status: 'ready', issue: null });
    },
  );

  it('reports a zone the athlete does not have', async () => {
    const result = await setup().check([zoneStep()]);
    expect(result.WAHOO.status).toBe('rejected');
  });

  it('keeps the other devices when one check breaks', async () => {
    const { check, prisma } = setup({ providers: ['GARMIN', 'INTERVALS_ICU'] });
    prisma.athleteMetric.findMany.mockRejectedValue(new Error('db'));
    const result = await check([step()]);
    expect(Object.keys(result)).toEqual(['INTERVALS_ICU']);
  });

  it('names the step without a target that Wahoo refuses', async () => {
    const result = await setup().check([step(), step({ targets: [] })]);
    expect(result.WAHOO.issue).toEqual({
      code: 'missing_target',
      step: { stepIndex: 1 },
    });
    expect(result.INTERVALS_ICU.status).toBe('ready');
  });

  it('accepts a first zone of 0-185 W on Wahoo, not on Intervals.icu', async () => {
    const result = await setup().check([step({ targets: [power(0, 185)] })]);
    expect(result.WAHOO.status).toBe('ready');
    expect(result.INTERVALS_ICU.issue).toEqual({
      code: 'invalid_target_range',
      step: { stepIndex: 0 },
    });
  });

  it('reports an empty repeat block', async () => {
    const result = await setup().check([step(), repeat([])]);
    for (const device of [result.WAHOO, result.INTERVALS_ICU])
      expect(device.issue).toEqual({
        code: 'invalid_repeat',
        step: { stepIndex: 1 },
      });
  });

  it('points at the step inside a repeat, not at its expanded copy', async () => {
    const result = await setup().check([
      step(),
      repeat([
        step(),
        step({
          durationType: WORKOUT_DURATION_TYPE.DISTANCE,
          durationValue: 1000,
          targets: [],
        }),
      ]),
    ]);
    const path = { stepIndex: 1, childIndex: 1 };
    expect(result.WAHOO.issue).toEqual({ code: 'missing_target', step: path });
    expect(result.INTERVALS_ICU.issue).toEqual({
      code: 'unsupported_duration',
      step: path,
    });
  });

  it('says a percentage target needs the athlete threshold on Wahoo', async () => {
    const result = await setup().check([
      step({ targets: [power(0.8, 0.9, 'FTP_CYCLING')] }),
    ]);
    expect(result.WAHOO.issue?.code).toBe('missing_metric');
    // Intervals.icu takes the percentage and applies its own FTP
    expect(result.INTERVALS_ICU.status).toBe('ready');
  });

  it('keeps another sport in OpenAthlete without calling it a fault', async () => {
    const result = await setup().check(
      [step({ targets: [] })],
      SPORT_TYPE.RUNNING,
    );
    expect(result.WAHOO).toMatchObject({ status: 'not_sent', issue: null });
  });

  it('refuses a user without access to the athlete', async () => {
    const { check, prisma } = setup({ allowed: false });
    await expect(check([step()])).rejects.toThrow(ForbiddenException);
    expect(prisma.providerAccount.findMany).not.toHaveBeenCalled();
  });

  it('returns only the code of an earlier failed send', async () => {
    const { check } = setup({
      failures: [
        { provider: 'WAHOO', errorCode: 'missing_target' },
        { provider: 'INTERVALS_ICU', errorCode: 'ECONNRESET' },
      ],
    });
    const result = await check([step()], SPORT_TYPE.CYCLING, 4);
    expect(result.WAHOO.lastFailure).toEqual({ code: 'missing_target' });
    expect(result.INTERVALS_ICU.lastFailure).toEqual({ code: null });
  });
});
