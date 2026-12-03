import { Module, forwardRef } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import { AuthModule } from '../auth';
import { CoreModule } from '../core';
import { QueueCoreModule } from '../queue/queue-core.module';
import { ActivityDescriptionController } from './activity-description/activity-description.controller';
import { ActivityDescriptionService } from './activity-description/activity-description.service';
import { CorosAdapter } from './adapters/coros.adapter';
import { GarminAdapter } from './adapters/garmin.adapter';
import { IntervalsAdapter } from './adapters/intervals.adapter';
import { SuuntoAdapter } from './adapters/suunto.adapter';
import { WahooAdapter } from './adapters/wahoo.adapter';
import {
  ProviderOAuthController,
  WahooAuthorizationGuard,
} from './controllers/provider-oauth.controller';
import { WorkoutExportController } from './controllers/workout-export.controller';
import { ProviderExportService } from './export.service';
import { GarminPersonalClient } from './garmin-personal/garmin-personal-client';
import {
  GarminPersonalController,
  GarminPersonalEnabledGuard,
} from './garmin-personal/garmin-personal-controller';
import {
  GarminPersonalProcessor,
  GarminPersonalScheduler,
} from './garmin-personal/garmin-personal-processor';
import { GarminPersonalService } from './garmin-personal/garmin-personal-service';
import { ProviderSyncLockService } from './provider-sync-lock.service';
import {
  CorosProviderService,
  GarminProviderService,
  PolarProviderService,
  StravaProviderService,
  SuuntoProviderService,
  WahooProviderService,
} from './providers';
import { IntervalsOAuthService } from './providers/intervals-oauth.service';
import { IntervalsProviderService } from './providers/intervals.provider.service';
import { ProviderExportScheduler } from './scheduler.service';
import { WorkoutExportCheckService } from './workout-export-check.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuthModule,
    forwardRef(() => CoreModule),
    EventEmitterModule,
    QueueCoreModule,
  ],
  // Before the OAuth controller, whose :provider routes would catch their paths
  controllers: [
    ActivityDescriptionController,
    GarminPersonalController,
    ProviderOAuthController,
    WorkoutExportController,
  ],
  providers: [
    GarminPersonalClient,
    GarminPersonalService,
    GarminPersonalEnabledGuard,
    ...(process.env.GARMIN_PERSONAL_API_ENABLED === 'true' &&
    process.env.ENABLE_ACTIVITY_IMPORT === 'true'
      ? [GarminPersonalProcessor, GarminPersonalScheduler]
      : []),
    GarminAdapter,
    SuuntoAdapter,
    CorosAdapter,
    WahooAdapter,
    IntervalsAdapter,
    WahooAuthorizationGuard,
    ProviderExportService,
    ProviderSyncLockService,
    ProviderExportScheduler,
    WorkoutExportCheckService,
    StravaProviderService,
    GarminProviderService,
    SuuntoProviderService,
    CorosProviderService,
    PolarProviderService,
    WahooProviderService,
    IntervalsOAuthService,
    IntervalsProviderService,
    ActivityDescriptionService,
  ],
  exports: [
    ActivityDescriptionService,
    ProviderSyncLockService,
    ProviderExportService,
    StravaProviderService,
    GarminProviderService,
    SuuntoProviderService,
    CorosProviderService,
    PolarProviderService,
    WahooProviderService,
    IntervalsOAuthService,
    IntervalsProviderService,
  ],
})
export class ProvidersSyncModule {}
