import axios, { isAxiosError } from 'axios';
import { UnrecoverableError } from 'bullmq';
import { gunzipSync } from 'node:zlib';
import { z } from 'zod';

import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';

import {
  ConnectorProvider,
  EventType,
  Prisma,
  ProviderAccount,
} from '@openathlete/database';
import { ApiEnvSchemaType, SPORT_TYPE } from '@openathlete/shared';

import { ActivityFileParserService } from '../../core/helpers/activity-file-parser.service';
import {
  MAX_MANUAL_FIT_BYTES,
  prepareManualFit,
} from '../../core/helpers/manual-fit-import';
import { PrismaService } from '../../prisma/services/prisma.service';
import { QueueService } from '../../queue/queue.service';
import { configuredProviders } from '../base/provider-config';
import {
  ImportResult,
  ImportedActivity,
} from '../base/provider-import.interface';
import { ProviderRateLimitError } from '../errors/provider-rate-limit.error';
import { IntervalsOAuthService } from './intervals-oauth.service';
import { intervalsRateLimit } from './intervals-rate-limit';

const BASE_URL = 'https://intervals.icu/api/v1';
const TIMEOUT_MS = 15_000;
const LOOKBACK_MS = 7 * 86_400_000;
const MAX_LIST_BYTES = 1024 * 1024;
const PROVIDER = ConnectorProvider.INTERVALS_ICU;
const remoteIdSchema = z.string().regex(/^i\d{1,20}$/);
const rideSummarySchema = z.object({
  id: remoteIdSchema,
  name: z.string().trim().min(1),
  start_date: z.string().datetime({ offset: true }),
  elapsed_time: z
    .number()
    .positive()
    .max(7 * 86_400),
  moving_time: z.number().nonnegative().nullish(),
  file_type: z.string(),
  // Avoid pulling direct Garmin/Wahoo/etc. connections through the bridge.
  source: z.enum(['OAUTH_CLIENT', 'UPLOAD', 'DROPBOX']),
  type: z.enum([
    'Ride',
    'MountainBikeRide',
    'GravelRide',
    'VirtualRide',
    'EBikeRide',
    'EMountainBikeRide',
  ]),
});
const queuedRideSchema = z.object({
  intervalsId: remoteIdSchema,
  intervalsAthleteId: z.string().min(1),
});

@Injectable()
export class IntervalsProviderService {
  private readonly logger = new Logger(IntervalsProviderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<ApiEnvSchemaType>,
    private readonly oauth: IntervalsOAuthService,
    @Inject(forwardRef(() => ActivityFileParserService))
    private readonly parser: ActivityFileParserService,
    private readonly queue: QueueService,
  ) {}

  private externalId(athleteId: number, intervalsId: string): string {
    return `intervals-icu-${athleteId}-${intervalsId}`;
  }

  private requestOptions(account: ProviderAccount) {
    return {
      headers: { Authorization: `Bearer ${this.oauth.accessToken(account)}` },
      maxRedirects: 0,
      timeout: TIMEOUT_MS,
    };
  }

  async listRecentRides(account: ProviderAccount): Promise<ImportedActivity[]> {
    if (!account.externalUserId) return [];

    let data: unknown;
    try {
      ({ data } = await axios.get<unknown>(`${BASE_URL}/athlete/0/activities`, {
        ...this.requestOptions(account),
        params: {
          oldest: new Date(Date.now() - LOOKBACK_MS).toISOString().slice(0, 10),
          fields:
            'id,name,start_date,elapsed_time,moving_time,file_type,source,type',
        },
        maxContentLength: MAX_LIST_BYTES,
      }));
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) {
        await this.prisma.providerAccount.updateMany({
          where: {
            providerAccountId: account.providerAccountId,
            accessToken: account.accessToken,
            status: 'active',
          },
          data: { status: 'revoked', accessToken: '' },
        });
        return [];
      }
      throw (
        intervalsRateLimit(error) ??
        new Error('Intervals.icu activity list request failed')
      );
    }

    if (!Array.isArray(data))
      throw new Error('Invalid Intervals.icu activity list');
    const rides: ImportedActivity[] = [];
    for (const item of data) {
      const result = rideSummarySchema.safeParse(item);
      if (!result.success || result.data.file_type.toLowerCase() !== 'fit')
        continue;
      const ride = result.data;
      const startDate = new Date(ride.start_date);
      rides.push({
        externalId: this.externalId(account.athleteId, ride.id),
        name: ride.name.slice(0, 100),
        startDate,
        endDate: new Date(startDate.getTime() + ride.elapsed_time * 1000),
        duration: ride.moving_time ?? ride.elapsed_time,
        sport: SPORT_TYPE.CYCLING,
        intervalsId: ride.id,
        intervalsAthleteId: account.externalUserId,
      });
    }
    return rides;
  }

  private async downloadFit(
    account: ProviderAccount,
    id: string,
  ): Promise<Buffer> {
    let compressed: Buffer;
    try {
      const response = await axios.get<ArrayBuffer>(
        `${BASE_URL}/activity/${id}/file`,
        {
          ...this.requestOptions(account),
          responseType: 'arraybuffer',
          decompress: false,
          maxContentLength: MAX_MANUAL_FIT_BYTES,
        },
      );
      compressed = Buffer.from(response.data);
    } catch (error) {
      if (
        isAxiosError(error) &&
        [401, 403, 404].includes(error.response?.status ?? 0)
      ) {
        throw new UnrecoverableError(
          'Intervals.icu activity file is unavailable',
        );
      }
      throw (
        intervalsRateLimit(error) ??
        new Error('Intervals.icu activity file request failed')
      );
    }
    try {
      const fit =
        compressed[0] === 0x1f && compressed[1] === 0x8b
          ? gunzipSync(compressed, { maxOutputLength: MAX_MANUAL_FIT_BYTES })
          : compressed;
      if (
        fit.length > MAX_MANUAL_FIT_BYTES ||
        fit.toString('ascii', 8, 12) !== '.FIT'
      )
        throw new Error('Not a FIT file');
      return fit;
    } catch {
      throw new UnrecoverableError('Invalid Intervals.icu FIT file');
    }
  }

  async importActivity(
    account: ProviderAccount,
    activity: ImportedActivity,
  ): Promise<ImportResult> {
    const source = queuedRideSchema.safeParse(activity);
    if (
      !source.success ||
      source.data.intervalsAthleteId !== account.externalUserId ||
      activity.externalId !==
        this.externalId(account.athleteId, source.data.intervalsId)
    ) {
      throw new UnrecoverableError('Intervals.icu connection changed');
    }

    const where = {
      externalId: activity.externalId,
      provider: PROVIDER,
      event: { athleteId: account.athleteId },
    };
    const existing = await this.prisma.eventActivity.findUnique({ where });
    if (existing) return { activity: existing, created: false };

    const fit = await this.downloadFit(account, source.data.intervalsId);
    let recording: ReturnType<typeof prepareManualFit>;
    try {
      recording = prepareManualFit(
        await this.parser.parseByFileType(Uint8Array.from(fit).buffer, 'FIT'),
      );
    } catch {
      throw new UnrecoverableError(
        'Intervals.icu FIT recording could not be read',
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Serialize the save with disconnect and with other jobs for this account.
        await tx.$executeRaw`SELECT 1 FROM provider_account
        WHERE provider_account_id = ${account.providerAccountId} FOR UPDATE`;
        const current = await tx.providerAccount.findUnique({
          where: { providerAccountId: account.providerAccountId },
        });
        if (
          !current ||
          current.status !== 'active' ||
          !current.importActivitiesEnabled ||
          current.accessToken !== account.accessToken
        ) {
          throw new UnrecoverableError('Intervals.icu connection changed');
        }
        const duplicate = await tx.eventActivity.findUnique({ where });
        if (duplicate) return { activity: duplicate, created: false };
        const saved = await tx.eventActivity.create({
          data: {
            event: {
              create: {
                athleteId: account.athleteId,
                type: EventType.ACTIVITY,
                name: activity.name,
                startDate: recording.startDate,
                endDate: recording.endDate,
              },
            },
            ...recording.activity,
            externalId: activity.externalId,
            provider: PROVIDER,
            stream: recording.details
              .stream as unknown as Prisma.InputJsonObject,
            segments: { create: recording.details.segments },
          },
        });
        return { activity: saved, created: true };
      },
      { timeout: 15_000 },
    );
  }

  /** Queues rides of the last week that are not saved yet. Never throws. */
  async syncAccount(account: ProviderAccount): Promise<'rate-limited' | void> {
    if (!account.importActivitiesEnabled) return;
    try {
      const rides = await this.listRecentRides(account);
      if (!rides.length) return;
      const existing = await this.prisma.eventActivity.findMany({
        where: { externalId: { in: rides.map((ride) => ride.externalId) } },
        select: { externalId: true },
      });
      const ids = new Set(existing.map(({ externalId }) => externalId));
      await this.queue.addActivityImportJobs(
        account,
        rides.filter(({ externalId }) => !ids.has(externalId)),
      );
    } catch (error) {
      this.logger.warn(
        `Intervals.icu sync failed for account ${account.providerAccountId}`,
      );
      if (error instanceof ProviderRateLimitError) return 'rate-limited';
    }
  }

  // Hourly: Intervals.icu limits daily requests per athlete
  @Cron('17 * * * *', { timeZone: 'UTC', waitForCompletion: true })
  async queuePeriodicSync(): Promise<void> {
    if (
      this.config.get('ENABLE_ACTIVITY_IMPORT') !== true ||
      !configuredProviders((key) => this.config.get(key)).includes(PROVIDER)
    )
      return;

    const accounts = await this.prisma.providerAccount.findMany({
      where: {
        provider: PROVIDER,
        status: 'active',
        importActivitiesEnabled: true,
      },
    });
    for (const account of accounts) {
      // The quota is shared: leave the other accounts to the next run
      if ((await this.syncAccount(account)) === 'rate-limited') return;
    }
  }
}
