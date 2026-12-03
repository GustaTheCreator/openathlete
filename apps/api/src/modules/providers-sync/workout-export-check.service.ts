import { subject } from '@casl/ability';

import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { ConnectorProvider } from '@openathlete/database';
import {
  normalizeWorkoutForExport,
  workoutExportIssueCodeSchema,
} from '@openathlete/shared';
import type {
  CheckWorkoutExportDto,
  CheckWorkoutExportResponseDto,
  WorkoutExportDevice,
} from '@openathlete/shared';

import { mapDraftWorkoutToDto } from 'src/modules/core/mappers/workout.mapper';

import { CaslAbilityFactory } from '../auth';
import type { AuthUser } from '../auth/decorators/user.decorator';
import { PrismaService } from '../prisma/services/prisma.service';
import { ProviderExportService } from './export.service';

const DEVICE_PROVIDERS = {
  GARMIN: 'garmin',
  SUUNTO: 'suunto',
  COROS: 'coros',
  WAHOO: 'wahoo',
  INTERVALS_ICU: 'intervals_icu',
} as const;

type DeviceProvider = keyof typeof DEVICE_PROVIDERS;

/** Warns about a workout a device would refuse, while it is still being planned */
@Injectable()
export class WorkoutExportCheckService {
  private readonly logger = new Logger(WorkoutExportCheckService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly abilities: CaslAbilityFactory,
    private readonly exportService: ProviderExportService,
  ) {}

  async check(
    user: AuthUser,
    { athleteId, sport, steps, eventId }: CheckWorkoutExportDto,
  ): Promise<CheckWorkoutExportResponseDto> {
    const athlete = await this.prisma.athlete.findUnique({
      where: { athleteId },
    });
    if (!athlete) throw new NotFoundException('Athlete not found');
    const ability = await this.abilities.getFor({ user });
    if (!ability.can('read', subject('Athlete', athlete)))
      throw new ForbiddenException('Not allowed to access this athlete');

    // The devices WorkoutSyncListener would send this athlete's sessions to
    const accounts = await this.prisma.providerAccount.findMany({
      where: {
        athleteId,
        provider: {
          in: Object.keys(DEVICE_PROVIDERS) as ConnectorProvider[],
        },
        status: 'active',
        exportWorkoutsEnabled: true,
      },
      select: { provider: true },
      orderBy: { provider: 'asc' },
    });
    if (!accounts.length) return { devices: [] };

    const workout = mapDraftWorkoutToDto(steps);
    const normalized = normalizeWorkoutForExport({ sport, workout });
    const failures = eventId
      ? await this.failedSends(athleteId, eventId)
      : new Map<ConnectorProvider, WorkoutExportDevice['lastFailure']>();

    const devices: WorkoutExportDevice[] = [];
    for (const account of accounts) {
      const provider = account.provider as DeviceProvider;
      try {
        const result = await this.exportService.checkPlannedWorkout(
          DEVICE_PROVIDERS[provider],
          { athleteId, workout, normalized },
        );
        devices.push({
          provider,
          ...result,
          lastFailure: failures.get(account.provider) ?? null,
        });
      } catch (error) {
        // One device's unexpected fault must not blank the others
        this.logger.warn(
          `Workout check failed for ${provider}: ${error instanceof Error ? error.name : 'unknown'}`,
        );
      }
    }
    return { devices };
  }

  /** Only the typed code leaves the server, never the provider's own text */
  private async failedSends(athleteId: number, eventId: number) {
    const saved = await this.prisma.workout.findFirst({
      where: { eventTraining: { event: { eventId, athleteId } } },
      select: { workoutId: true },
    });
    const rows = saved
      ? await this.prisma.providerWorkoutExport.findMany({
          where: { athleteId, workoutId: saved.workoutId, status: 'failed' },
          select: { provider: true, errorCode: true },
        })
      : [];
    return new Map(
      rows.map(({ provider, errorCode }) => {
        const code = workoutExportIssueCodeSchema.safeParse(errorCode);
        return [provider, { code: code.success ? code.data : null }];
      }),
    );
  }
}
