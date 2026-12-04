import axios from 'axios';

import { ConnectorProvider } from '@openathlete/database';
import type { NormalizedWorkout } from '@openathlete/shared';

import { ProviderRateLimitError } from '../errors/provider-rate-limit.error';
import { IntervalsAdapter } from './intervals.adapter';

jest.mock('axios', () => ({
  __esModule: true,
  default: { request: jest.fn() },
  isAxiosError: jest.fn((error) => Boolean(error?.response)),
}));

function setup(scopes = 'ACTIVITY:READ CALENDAR:WRITE') {
  const account = {
    providerAccountId: 7,
    athleteId: 42,
    provider: ConnectorProvider.INTERVALS_ICU,
    accessToken: 'encrypted',
    scopes,
    status: 'active',
    exportWorkoutsEnabled: true,
  };
  const prisma = {
    providerAccount: {
      findFirst: jest.fn().mockResolvedValue(account),
      updateMany: jest.fn(),
    },
    athleteMetric: { findMany: jest.fn().mockResolvedValue([]) },
    trainingZone: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const oauth = { accessToken: jest.fn().mockReturnValue('secret-token') };
  const adapter = new IntervalsAdapter(prisma as never, oauth as never);
  return { adapter, prisma, oauth };
}

const normalized = {
  sport: 'CYCLING',
  title: 'VO2 set',
  description: 'Ignored free text',
  steps: [
    {
      orderIndex: 0,
      stepType: 'STEADY',
      durationType: 'TIME',
      durationValue: 600,
      targets: [
        {
          targetType: 'POWER',
          targetMin: 1.1,
          targetMax: 1.2,
          metricType: 'FTP_CYCLING',
        },
      ],
    },
  ],
} as unknown as NormalizedWorkout;

describe('IntervalsAdapter', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sends a zone target in watts', async () => {
    jest.mocked(axios.request).mockResolvedValue({
      data: [{ id: 123, external_id: 'openathlete-42-9' }],
    } as never);
    const { adapter, prisma } = setup();
    prisma.trainingZone.findMany.mockResolvedValue([
      {
        trainingZoneId: 7,
        type: 'POWER',
        values: [{ min: 0, max: 185, sports: [] }],
      },
    ]);
    await adapter.upsertPlannedWorkout({
      athleteId: 42,
      workoutId: 9,
      date: '2026-11-22',
      normalized: {
        ...normalized,
        steps: [
          {
            ...normalized.steps[0],
            targets: [{ targetType: 'ZONE', targetValue: 7 }],
          },
        ],
      },
    });
    expect(axios.request).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [expect.objectContaining({ description: '- 10m 1-185w' })],
      }),
    );
  });

  it('upserts a stable calendar event from structured timed steps', async () => {
    jest.mocked(axios.request).mockResolvedValue({
      data: [{ id: 123, external_id: 'openathlete-42-9' }],
    } as never);
    const { adapter, oauth } = setup();
    await expect(
      adapter.upsertPlannedWorkout({
        athleteId: 42,
        workoutId: 9,
        date: '2026-11-22',
        normalized,
      }),
    ).resolves.toEqual({ externalId: 'openathlete-42-9', scheduleId: '123' });
    expect(axios.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'post',
        url: 'https://intervals.icu/api/v1/athlete/0/events/bulk?upsert=true',
        headers: { Authorization: 'Bearer secret-token' },
        data: [
          expect.objectContaining({
            category: 'WORKOUT',
            external_id: 'openathlete-42-9',
            description: '- 10m 110-120%',
          }),
        ],
      }),
    );
    expect(oauth.accessToken).toHaveBeenCalledTimes(1);
  });

  it('requires explicit calendar write consent', async () => {
    const { adapter, oauth } = setup('ACTIVITY:READ');
    await expect(
      adapter.upsertPlannedWorkout({
        athleteId: 42,
        workoutId: 9,
        date: '2026-11-22',
        normalized,
      }),
    ).rejects.toThrow('CALENDAR:WRITE');
    expect(axios.request).not.toHaveBeenCalled();
    expect(oauth.accessToken).not.toHaveBeenCalled();
  });

  it('deletes an accepted event by its stable id even if the receipt is pending', async () => {
    jest.mocked(axios.request).mockResolvedValue({ data: 1 } as never);
    const { adapter } = setup();
    await adapter.deletePlannedWorkout({ athleteId: 42, workoutId: 9 });
    expect(axios.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'put',
        url: 'https://intervals.icu/api/v1/athlete/0/events/bulk-delete',
        data: [{ external_id: 'openathlete-42-9' }],
      }),
    );
  });

  it('does not claim success when the returned event has another external id', async () => {
    jest.mocked(axios.request).mockResolvedValue({
      data: [{ id: 123, external_id: 'someone-elses-event' }],
    } as never);
    const { adapter } = setup();
    await expect(
      adapter.upsertPlannedWorkout({
        athleteId: 42,
        workoutId: 9,
        date: '2026-11-22',
        normalized,
      }),
    ).rejects.toThrow('did not confirm');
  });

  it.each(['MOUNTAIN_BIKE_RIDE', 'VIRTUAL_RIDE', 'GRAVEL_RIDE'])(
    'sends a %s workout as a plain Ride',
    async (sport) => {
      jest.mocked(axios.request).mockResolvedValue({
        data: [{ id: 123, external_id: 'openathlete-42-9' }],
      } as never);
      const { adapter } = setup();
      await adapter.upsertPlannedWorkout({
        athleteId: 42,
        workoutId: 9,
        date: '2026-11-22',
        normalized: { ...normalized, sport } as NormalizedWorkout,
      });
      expect(axios.request).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [expect.objectContaining({ type: 'Ride' })],
        }),
      );
    },
  );

  it('does not export a run', async () => {
    const { adapter } = setup();
    const run = { ...normalized, sport: 'RUNNING' } as NormalizedWorkout;
    expect(adapter.canExport(run)).toBe(false);
    await expect(
      adapter.upsertPlannedWorkout({
        athleteId: 42,
        workoutId: 9,
        date: '2026-11-22',
        normalized: run,
      }),
    ).rejects.toThrow('cycling only');
    expect(axios.request).not.toHaveBeenCalled();
  });

  it('removes the older event when the workout can no longer be expressed', async () => {
    jest.mocked(axios.request).mockResolvedValue({ data: 1 } as never);
    const { adapter } = setup();
    await expect(
      adapter.upsertPlannedWorkout({
        athleteId: 42,
        workoutId: 9,
        date: '2026-11-22',
        normalized: {
          ...normalized,
          steps: [{ ...normalized.steps[0], durationType: 'DISTANCE' }],
        } as NormalizedWorkout,
      }),
    ).rejects.toThrow();
    expect(axios.request).toHaveBeenCalledTimes(1);
    expect(axios.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://intervals.icu/api/v1/athlete/0/events/bulk-delete',
      }),
    );
  });

  it('reports a 429 as a rate limit that honors Retry-After', async () => {
    jest.mocked(axios.request).mockRejectedValue({
      response: { status: 429, headers: { 'retry-after': '120' } },
    });
    const { adapter } = setup();
    const failure = adapter.upsertPlannedWorkout({
      athleteId: 42,
      workoutId: 9,
      date: '2026-11-22',
      normalized,
    });
    await expect(failure).rejects.toBeInstanceOf(ProviderRateLimitError);
    await expect(failure).rejects.toMatchObject({ retryAfterMs: 120_000 });
  });
});
