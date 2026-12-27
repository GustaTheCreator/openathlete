import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { TrainingEvent } from '@openathlete/shared';

import { CaslAbilityFactory } from 'src/modules/auth';
import { AuthUser } from 'src/modules/auth/decorators/user.decorator';
import {
  DELETED_ATHLETE_ID,
  DELETED_USER_ID,
  accountFixtureSql,
} from 'src/modules/auth/services/account-deletion.fixture';
import { PrismaService } from 'src/modules/prisma/services/prisma.service';

import { EventController } from '../controllers/event.controller';
import { EventService } from './event.service';
import { WorkoutService } from './workout.service';

// An ESM package Jest cannot load, pulled in by the FIT import; unused here
jest.mock('@garmin/fitsdk', () => ({}));

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
if (!databaseUrl)
  throw new Error(
    'INTEGRATION_DATABASE_URL must point to a disposable test database',
  );

// The fixture's training (event 3001) has workout 3201: a warm-up (3301),
// then a repeat (3302) of one interval (3303). The race 3003 has no workout.
const EVENT_ID = 3001;
const RACE_ID = 3003;
const EMPTY_ID = 3999;

describe('the workout endpoints of an event (PostgreSQL)', () => {
  let prisma: PrismaService;
  let controller: EventController;
  const athlete = {
    userId: DELETED_USER_ID,
    email: 'athlete@example.com',
    athlete: { athleteId: DELETED_ATHLETE_ID },
    coachAthletes: [],
  } as unknown as AuthUser;
  const stranger = {
    userId: 9999,
    email: 'stranger@example.com',
    athlete: { athleteId: 9999 },
    coachAthletes: [],
  } as unknown as AuthUser;

  beforeAll(async () => {
    prisma = new PrismaService({ datasourceUrl: databaseUrl });
    await prisma.$connect();
    const module = await Test.createTestingModule({
      controllers: [EventController],
      providers: [
        EventService,
        WorkoutService,
        CaslAbilityFactory,
        { provide: PrismaService, useValue: prisma },
      ],
    })
      .useMocker(() => ({}))
      .compile();
    controller = module.get(EventController);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    const tables = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`;
    await prisma.$executeRawUnsafe(
      `TRUNCATE ${tables.map((t) => `"${t.table_name}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );
    for (const sql of accountFixtureSql) await prisma.$executeRawUnsafe(sql);
    await prisma.event.create({
      data: {
        eventId: EMPTY_ID,
        name: 'Empty',
        type: 'TRAINING',
        startDate: new Date('2026-01-08T00:00:00Z'),
        endDate: new Date('2026-01-08T01:00:00Z'),
        athleteId: DELETED_ATHLETE_ID,
        training: { create: { sport: 'RUNNING' } },
      },
    });
  });

  const orders = async () =>
    (
      await prisma.workoutStep.findMany({
        where: { workoutId: 3201 },
        orderBy: { workoutStepId: 'asc' },
      })
    ).map((step) => [step.workoutStepId, step.orderIndex]);
  const swap = {
    stepOrders: [
      { stepId: 3301, order: 1 },
      { stepId: 3302, order: 0 },
    ],
  };

  it('reorders the steps and returns the event', async () => {
    const event = (await controller.reorderWorkoutSteps(
      athlete,
      EVENT_ID,
      swap,
    )) as unknown as TrainingEvent;
    expect(event.eventId).toBe(EVENT_ID);
    expect(event.workout?.steps?.map((step) => step.stepType)).toEqual([
      'REPEAT',
      'WARMUP',
    ]);
  });

  it('reorders nothing for another user, nor with a step of another workout', async () => {
    const before = await orders();
    await expect(
      controller.reorderWorkoutSteps(stranger, EVENT_ID, swap),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      controller.reorderWorkoutSteps(athlete, EVENT_ID, {
        stepOrders: [...swap.stepOrders, { stepId: 9999, order: 2 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await orders()).toEqual(before);
  });

  it('copies a workout onto a session without one and returns it', async () => {
    const event = (await controller.duplicateWorkout(athlete, EVENT_ID, {
      targetTrainingId: EMPTY_ID,
    })) as unknown as TrainingEvent;
    expect(event.eventId).toBe(EMPTY_ID);
    expect(event.workout?.workoutId).not.toBe(3201);
    expect(event.workout?.steps?.map((step) => step.stepType)).toEqual([
      'WARMUP',
      'REPEAT',
    ]);
  });

  it('copies no workout for another user, onto a race, or over another workout', async () => {
    const count = await prisma.workout.count();
    await expect(
      controller.duplicateWorkout(stranger, EVENT_ID, {
        targetTrainingId: EMPTY_ID,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      controller.duplicateWorkout(athlete, EVENT_ID, {
        targetTrainingId: RACE_ID,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      controller.duplicateWorkout(athlete, EVENT_ID, {
        targetTrainingId: EVENT_ID,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await prisma.workout.count()).toBe(count);
  });
});
