import { QueueService } from './queue.service';

describe('QueueService activity imports', () => {
  const account = {
    provider: 'STRAVA',
    providerAccountId: 12,
  } as never;
  const activity = {
    externalId: 'activity-1',
    startDate: '2026-01-01',
  } as never;
  let queue: { getJob: jest.Mock; add: jest.Mock; addBulk: jest.Mock };
  let redis: {
    set: jest.Mock;
    defineCommand: jest.Mock;
    runCommand: jest.Mock;
  };
  let service: QueueService;

  beforeEach(() => {
    queue = {
      getJob: jest.fn().mockResolvedValue(undefined),
      add: jest.fn().mockResolvedValue(undefined),
      addBulk: jest.fn().mockResolvedValue(undefined),
    };
    redis = {
      set: jest.fn().mockResolvedValue('OK'),
      defineCommand: jest.fn(),
      runCommand: jest.fn().mockResolvedValue(1),
    };
    Object.defineProperty(queue, 'client', { value: Promise.resolve(redis) });
    service = new QueueService(
      queue as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  });

  it('stores a namespaced one-use Intervals.icu state bound to the verifier and user', async () => {
    await service.rememberIntervalsIcuOAuth(
      's'.repeat(43),
      17,
      'verifier',
      'workout_export',
    );
    const [key, serialized, options] = redis.set.mock.calls[0] as [
      string,
      string,
      { EX: number },
    ];
    const saved = JSON.parse(serialized) as {
      userId: number;
      challenge: string;
      intent: string;
    };
    expect(key).toBe(`openathlete:intervals-icu:oauth:${'s'.repeat(43)}`);
    expect(saved.userId).toBe(17);
    expect(saved.challenge).toMatch(/^[a-f0-9]{64}$/);
    expect(saved.intent).toBe('workout_export');
    expect(options).toEqual({ EX: 600 });
  });

  it('atomically consumes Intervals.icu state once and rejects malformed state', async () => {
    redis.runCommand.mockResolvedValueOnce('connect');
    await expect(
      service.consumeIntervalsIcuOAuth('s'.repeat(43), 17, 'verifier'),
    ).resolves.toBe('connect');
    expect(redis.runCommand).toHaveBeenCalledWith('consumeIntervalsIcuOAuth', [
      `openathlete:intervals-icu:oauth:${'s'.repeat(43)}`,
      17,
      expect.any(String),
    ]);
    await expect(
      service.consumeIntervalsIcuOAuth('bad', 17, 'verifier'),
    ).resolves.toBeNull();
    expect(redis.runCommand).toHaveBeenCalledTimes(1);
  });

  it('propagates a bulk getJob failure', async () => {
    const error = new Error('Redis unavailable');
    queue.getJob.mockRejectedValue(error);

    await expect(
      service.addActivityImportJobs(account, [activity]),
    ).rejects.toBe(error);
    expect(queue.addBulk).not.toHaveBeenCalled();
  });

  it('binds history activities to the connected provider identity', async () => {
    await service.addActivityImportJobs(
      {
        provider: 'GARMIN',
        providerAccountId: 12,
        externalUserId: 'remote-123',
      } as never,
      [activity],
      true,
    );

    expect(queue.addBulk).toHaveBeenCalledWith([
      expect.objectContaining({
        data: {
          providerAccountId: 12,
          activity,
          bulkImport: true,
          providerExternalUserId: 'remote-123',
        },
      }),
    ]);
  });

  it.each(['getState', 'remove'] as const)(
    'propagates a bulk existing-job %s failure',
    async (operation) => {
      const error = new Error(`${operation} failed`);
      const existing = {
        getState: jest.fn().mockResolvedValue('completed'),
        remove: jest.fn().mockResolvedValue(undefined),
      };
      existing[operation].mockRejectedValue(error);
      queue.getJob.mockResolvedValue(existing);

      await expect(
        service.addActivityImportJobs(account, [activity]),
      ).rejects.toBe(error);
      expect(queue.addBulk).not.toHaveBeenCalled();
    },
  );
});
