import axios, { isAxiosError } from 'axios';

import { Injectable } from '@nestjs/common';

import {
  ConnectorProvider,
  MetricType,
  SportType,
} from '@openathlete/database';
import { WORKOUT_TARGET_TYPE, exportStepSources } from '@openathlete/shared';
import type { NormalizedWorkout } from '@openathlete/shared';

import { PrismaService } from '../../prisma/services/prisma.service';
import { WorkoutExportError } from '../errors/workout-export.error';
import { mapToIntervalsDescription } from '../mapping/intervals.mapper';
import type {
  SuuntoGuideContext,
  SuuntoZone,
} from '../mapping/suunto-guide.mapper';
import type {
  CheckWorkoutInput,
  DeletePlannedWorkoutInput,
  ProviderAdapter,
  UpsertPlannedWorkoutInput,
  UpsertPlannedWorkoutResult,
} from '../provider-adapter.interface';
import { IntervalsOAuthService } from '../providers/intervals-oauth.service';
import { intervalsRateLimit } from '../providers/intervals-rate-limit';

const API_BASE = 'https://intervals.icu/api/v1';
const WRITE_SCOPE = 'CALENDAR:WRITE';
const hasWriteScope = (scopes: string | null): boolean =>
  (scopes ?? '').split(/[\s,]+/).includes(WRITE_SCOPE);
const CYCLING_TYPES = new Set<SportType>([
  SportType.CYCLING,
  SportType.MOUNTAIN_BIKE_RIDE,
  SportType.GRAVEL_RIDE,
  SportType.E_BIKE_RIDE,
  SportType.E_MOUNTAIN_BIKE_RIDE,
  SportType.VIRTUAL_RIDE,
]);

@Injectable()
export class IntervalsAdapter implements ProviderAdapter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly oauth: IntervalsOAuthService,
  ) {}

  getProvider(): 'intervals_icu' {
    return 'intervals_icu';
  }

  canExport(normalized: NormalizedWorkout): boolean {
    return CYCLING_TYPES.has(normalized.sport);
  }

  private async findAccount(athleteId: number) {
    const account = await this.prisma.providerAccount.findFirst({
      where: {
        athleteId,
        provider: ConnectorProvider.INTERVALS_ICU,
        status: 'active',
        exportWorkoutsEnabled: true,
      },
    });
    if (!account)
      throw new Error('Intervals.icu workout export is not enabled');
    if (!hasWriteScope(account.scopes))
      throw new Error(
        'Intervals.icu connection does not have CALENDAR:WRITE permission',
      );
    return account;
  }

  /** What zone targets resolve against */
  private async zoneContext(
    athleteId: number,
    normalized: NormalizedWorkout,
  ): Promise<SuuntoGuideContext> {
    const usesZones = normalized.steps.some((step) =>
      step.targets.some(
        (target) => target.targetType === WORKOUT_TARGET_TYPE.ZONE,
      ),
    );
    if (!usesZones) return {};
    const [metrics, zones] = await Promise.all([
      this.prisma.athleteMetric.findMany({
        where: {
          athleteId,
          type: { in: [MetricType.FTP_CYCLING, MetricType.HR_MAX] },
        },
        orderBy: [{ type: 'asc' }, { date: 'desc' }],
        distinct: ['type'],
        select: { type: true, value: true },
      }),
      this.prisma.trainingZone.findMany({
        where: { athleteId },
        select: {
          trainingZoneId: true,
          type: true,
          values: { select: { min: true, max: true, sports: true } },
        },
      }),
    ]);
    return {
      metrics: Object.fromEntries(
        metrics.map((metric) => [metric.type, { value: metric.value }]),
      ),
      zones: zones as SuuntoZone[],
    };
  }

  private externalId(athleteId: number, workoutId: number): string {
    return `openathlete-${athleteId}-${workoutId}`;
  }

  private async request(
    account: NonNullable<Awaited<ReturnType<IntervalsAdapter['findAccount']>>>,
    method: 'post' | 'put',
    path: string,
    data: unknown,
  ): Promise<unknown> {
    try {
      const response = await axios.request<unknown>({
        method,
        url: `${API_BASE}${path}`,
        data,
        headers: { Authorization: `Bearer ${this.oauth.accessToken(account)}` },
        maxRedirects: 0,
        timeout: 15_000,
      });
      return response.data;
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
        throw new Error('Intervals.icu connection was revoked');
      }
      const limit = intervalsRateLimit(error);
      if (limit) throw limit;
      throw new Error(
        `Intervals.icu workout request failed${isAxiosError(error) && error.response?.status ? ` (${error.response.status})` : ''}`,
      );
    }
  }

  async checkWorkout(input: CheckWorkoutInput): Promise<void> {
    const context = await this.zoneContext(input.athleteId, input.normalized);
    try {
      mapToIntervalsDescription(input.normalized, context);
    } catch (error) {
      if (!(error instanceof WorkoutExportError) || !error.step) throw error;
      // The mapper counts expanded repeats; point at the builder's step
      throw new WorkoutExportError(
        error.code,
        error.message,
        exportStepSources(input.workout.steps ?? [])[error.step.stepIndex],
      );
    }
  }

  async upsertPlannedWorkout(
    input: UpsertPlannedWorkoutInput,
  ): Promise<UpsertPlannedWorkoutResult> {
    if (!this.canExport(input.normalized))
      throw new Error(
        'Intervals.icu structured workout export supports cycling only',
      );
    const account = await this.findAccount(input.athleteId);
    const externalId = this.externalId(input.athleteId, input.workoutId);
    // Outside the try: a database failure must not delete the sent workout
    const context = await this.zoneContext(input.athleteId, input.normalized);
    let description: string;
    try {
      description = mapToIntervalsDescription(input.normalized, context);
    } catch (error) {
      await this.request(account, 'put', '/athlete/0/events/bulk-delete', [
        { external_id: externalId },
      ]);
      throw error;
    }
    const event = {
      category: 'WORKOUT',
      start_date_local: `${input.date}T00:00:00`,
      // OnelapFit only lists plain rides, whatever the cycling discipline
      type: 'Ride',
      name: (input.normalized.title?.trim() || 'OpenAthlete workout').slice(
        0,
        100,
      ),
      description,
      external_id: externalId,
    };
    const result = await this.request(
      account,
      'post',
      '/athlete/0/events/bulk?upsert=true',
      [event],
    );
    if (
      !Array.isArray(result) ||
      result.length !== 1 ||
      typeof result[0] !== 'object' ||
      result[0] === null ||
      !('id' in result[0]) ||
      !('external_id' in result[0]) ||
      result[0].external_id !== externalId ||
      (typeof result[0].id !== 'string' && typeof result[0].id !== 'number')
    )
      throw new Error('Intervals.icu did not confirm the workout event');
    const id = result[0].id;
    return { externalId, scheduleId: String(id) };
  }

  async deletePlannedWorkout(input: DeletePlannedWorkoutInput): Promise<void> {
    const externalId =
      input.externalId ??
      (input.workoutId === undefined
        ? undefined
        : this.externalId(input.athleteId, input.workoutId));
    if (!externalId?.startsWith(`openathlete-${input.athleteId}-`)) return;
    const account = await this.prisma.providerAccount.findFirst({
      where: {
        athleteId: input.athleteId,
        provider: ConnectorProvider.INTERVALS_ICU,
        status: 'active',
      },
    });
    if (!account || !hasWriteScope(account.scopes)) return;
    await this.request(account, 'put', '/athlete/0/events/bulk-delete', [
      { external_id: externalId },
    ]);
  }
}
