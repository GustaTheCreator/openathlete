import axios, { AxiosError } from 'axios';
import { gzipSync } from 'node:zlib';

import { ConnectorProvider, ProviderAccount } from '@openathlete/database';

import { ProviderRateLimitError } from '../errors/provider-rate-limit.error';
import { IntervalsProviderService } from './intervals.provider.service';

jest.mock('../../core/helpers/activity-file-parser.service', () => ({
  ActivityFileParserService: class {},
}));

jest.mock('./intervals-oauth.service', () => ({
  IntervalsOAuthService: class {},
}));

const account = {
  athleteId: 41,
  providerAccountId: 12,
  provider: ConnectorProvider.INTERVALS_ICU,
  externalUserId: 'i876',
  accessToken: 'ciphertext',
  status: 'active',
  importActivitiesEnabled: true,
} as ProviderAccount;

const startDate = new Date('2026-11-19T10:00:00Z');
const summary = {
  id: 'i123',
  name: 'Morning ride',
  start_date: startDate.toISOString(),
  elapsed_time: 2000,
  moving_time: 1800,
  source: 'OAUTH_CLIENT',
  file_type: 'fit',
  type: 'Ride',
};
const queued = {
  externalId: 'intervals-icu-41-i123',
  name: summary.name,
  startDate,
  endDate: new Date('2026-11-19T10:33:20Z'),
  duration: 1800,
  sport: 'CYCLING',
  intervalsId: 'i123',
  intervalsAthleteId: 'i876',
};

describe('IntervalsProviderService', () => {
  const get = jest.spyOn(axios, 'get');
  const fit = Buffer.from('00000000.FITfake');

  function setup() {
    const eventActivity = {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ eventActivityId: 21 }),
    };
    const tx = {
      $executeRaw: jest.fn(),
      providerAccount: { findUnique: jest.fn().mockResolvedValue(account) },
      eventActivity,
    };
    const prisma = {
      providerAccount: {
        findMany: jest.fn().mockResolvedValue([account]),
        updateMany: jest.fn(),
      },
      eventActivity,
      $transaction: jest.fn(async (operation: (db: typeof tx) => unknown) =>
        operation(tx),
      ),
    };
    const config = {
      get: jest.fn((key: string) => {
        const settings: Record<string, string | boolean> = {
          ENABLE_ACTIVITY_IMPORT: true,
          INTERVALS_ICU_CLIENT_ID: 'client-id',
          INTERVALS_ICU_CLIENT_SECRET: 'client-secret',
          APP_URL: 'https://openathlete.test',
        };
        return settings[key];
      }),
    };
    const parser = {
      parseByFileType: jest.fn().mockResolvedValue({
        stream: { time: [0, 1, 2], watts: [205, 210, 198] },
        fit: {
          fileType: 4,
          decodeErrors: false,
          sessions: [
            {
              sport: 2,
              startTime: startDate,
              totalElapsedTime: 2000,
              totalTimerTime: 1800,
              totalDistance: 11000,
              avgPower: 205,
            },
          ],
        },
      }),
    };
    const queue = { addActivityImportJobs: jest.fn() };
    const oauth = { accessToken: jest.fn().mockReturnValue('decrypted') };
    const service = new IntervalsProviderService(
      prisma as never,
      config as never,
      oauth as never,
      parser as never,
      queue as never,
    );
    return { service, prisma, tx, parser, queue };
  }

  beforeEach(() => get.mockReset());
  afterAll(() => get.mockRestore());

  it('queues original FIT rides from the authenticated account and skips known imports', async () => {
    const { service, prisma, queue } = setup();
    get.mockResolvedValueOnce({
      data: [
        summary,
        { ...summary, id: 'i124', source: 'UPLOAD' },
        { ...summary, id: 'i125', source: 'GARMIN_CONNECT' },
        { ...summary, id: 'i126', source: 'STRAVA' },
        { ...summary, id: 'i127', file_type: 'gpx' },
        { ...summary, id: 'i128', start_date: '2026-11-19T10:00:00' },
        { ...summary, id: 'i129', type: 'Run' },
      ],
    });
    prisma.eventActivity.findMany.mockResolvedValue([
      { externalId: 'intervals-icu-41-i124' },
    ]);

    await service.queuePeriodicSync();

    expect(get).toHaveBeenCalledWith(
      'https://intervals.icu/api/v1/athlete/0/activities',
      expect.objectContaining({
        headers: { Authorization: 'Bearer decrypted' },
        maxRedirects: 0,
      }),
    );
    expect(queue.addActivityImportJobs).toHaveBeenCalledWith(account, [queued]);
  });

  it('revokes only the rejected credential on a listing 401', async () => {
    const { service, prisma } = setup();
    get.mockRejectedValueOnce(
      Object.assign(new AxiosError('redacted'), { response: { status: 401 } }),
    );
    await expect(service.listRecentRides(account)).resolves.toEqual([]);
    expect(prisma.providerAccount.updateMany).toHaveBeenCalledWith({
      where: {
        providerAccountId: 12,
        accessToken: 'ciphertext',
        status: 'active',
      },
      data: { status: 'revoked', accessToken: '' },
    });
  });

  it('decompresses the original FIT and stores its metrics in one transaction', async () => {
    const { service, tx, parser } = setup();
    get.mockResolvedValueOnce({ data: gzipSync(fit) });

    await expect(service.importActivity(account, queued)).resolves.toEqual({
      activity: { eventActivityId: 21 },
      created: true,
    });
    expect(parser.parseByFileType).toHaveBeenCalledWith(
      Uint8Array.from(fit).buffer,
      'FIT',
    );
    expect(tx.eventActivity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        externalId: queued.externalId,
        provider: ConnectorProvider.INTERVALS_ICU,
        averageWatts: 205,
        distance: 11000,
        event: {
          create: expect.objectContaining({ athleteId: 41, startDate }),
        },
      }),
    });
  });

  it('refuses work from another Intervals.icu account before requesting the FIT', async () => {
    const { service } = setup();
    await expect(
      service.importActivity(account, {
        ...queued,
        intervalsAthleteId: 'i999',
      }),
    ).rejects.toThrow('Intervals.icu connection changed');
    expect(get).not.toHaveBeenCalled();
  });

  it('discards a fetched ride when the connection changed during the download', async () => {
    const { service, tx } = setup();
    tx.providerAccount.findUnique.mockResolvedValue({
      ...account,
      accessToken: 'reconnected',
    });
    get.mockResolvedValueOnce({ data: fit });
    await expect(service.importActivity(account, queued)).rejects.toThrow(
      'Intervals.icu connection changed',
    );
    expect(tx.eventActivity.create).not.toHaveBeenCalled();
  });

  const rateLimited = () =>
    Object.assign(new AxiosError('redacted'), {
      response: { status: 429, headers: { 'retry-after': '60' } },
    });

  it('stops the periodic run at the first rate limit', async () => {
    const { service, prisma, queue } = setup();
    prisma.providerAccount.findMany.mockResolvedValue([account, account]);
    get.mockRejectedValue(rateLimited());
    await expect(service.queuePeriodicSync()).resolves.toBeUndefined();
    expect(get).toHaveBeenCalledTimes(1);
    expect(queue.addActivityImportJobs).not.toHaveBeenCalled();
  });

  it('continues with the next account after an ordinary failure', async () => {
    const { service, prisma, queue } = setup();
    prisma.providerAccount.findMany.mockResolvedValue([account, account]);
    get.mockRejectedValueOnce(new Error('offline'));
    get.mockResolvedValueOnce({ data: [summary] });
    await service.queuePeriodicSync();
    expect(queue.addActivityImportJobs).toHaveBeenCalledWith(account, [queued]);
  });

  it('leaves Intervals.icu alone when ride import is turned off', async () => {
    const { service } = setup();
    await service.syncAccount({ ...account, importActivitiesEnabled: false });
    expect(get).not.toHaveBeenCalled();
  });

  it('keeps a rate-limited FIT download retryable', async () => {
    const { service } = setup();
    get.mockRejectedValueOnce(rateLimited());
    await expect(
      service.importActivity(account, queued),
    ).rejects.toBeInstanceOf(ProviderRateLimitError);
  });
});
