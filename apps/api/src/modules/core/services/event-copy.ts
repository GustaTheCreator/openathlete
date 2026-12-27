import { subject } from '@casl/ability';

import { ForbiddenException } from '@nestjs/common';

import { EventType, Prisma, Event as PrismaEvent } from '@openathlete/database';

import { addZonedDays } from 'src/common/utils/time-zone';
import { CaslAbilityFactory } from 'src/modules/auth';

import { remapZonesForAthlete } from '../helpers/workout-zones';
import {
  mapPrismaWorkoutToDto,
  mapWorkoutDtoToPrisma,
} from '../mappers/workout.mapper';

/** What can be copied or moved: plans, never activities */
export const SHIFTABLE_TYPES = [
  EventType.TRAINING,
  EventType.COMPETITION,
  EventType.NOTE,
];

const WORKOUT_INCLUDE = {
  steps: {
    include: {
      targets: true,
      repeatBlock: { include: { childSteps: { include: { targets: true } } } },
    },
    orderBy: { orderIndex: 'asc' },
  },
} satisfies Prisma.WorkoutInclude;

export const SOURCE_INCLUDE = {
  training: { include: { workout: { include: WORKOUT_INCLUDE } } },
  competition: true,
  note: true,
  athlete: { select: { user: { select: { timeZone: true } } } },
} satisfies Prisma.EventInclude;

export type SourceEvent = Prisma.EventGetPayload<{
  include: typeof SOURCE_INCLUDE;
}>;

/** Same wall clock time, `offsetDays` later, in the athlete's time zone */
export function shiftedDates(event: SourceEvent, offsetDays: number) {
  const timeZone = event.athlete?.user.timeZone ?? 'UTC';
  return {
    startDate: addZonedDays(event.startDate, offsetDays, timeZone),
    endDate: addZonedDays(event.endDate, offsetDays, timeZone),
  };
}

/** Refuses to plan in a calendar the user may not write to */
export function assertCanPlanFor(
  ability: Awaited<ReturnType<CaslAbilityFactory['getFor']>>,
  athleteId: number,
) {
  if (!ability.can('create', subject('Event', { athleteId } as PrismaEvent))) {
    throw new ForbiddenException('You are not allowed to create this event');
  }
}

/** The source with its workout's zones translated to the athlete's own */
export async function withZonesOf(
  prisma: Parameters<typeof remapZonesForAthlete>[0],
  event: SourceEvent,
  athleteId: number,
): Promise<SourceEvent> {
  const { training } = event;
  if (!training?.workout) return event;
  const steps = await remapZonesForAthlete(
    prisma,
    athleteId,
    training.sport,
    training.workout.steps,
  );
  return {
    ...event,
    training: { ...training, workout: { ...training.workout, steps } },
  };
}

/**
 * A copy of the plan, with its workout. Not the link to an activity: the
 * copy is still to do. The load estimate does not depend on the date, so it
 * carries over instead of asking the AI again. It does depend on the athlete:
 * a copy for another one starts without it, for the caller to compute.
 */
export function copyOf(
  event: SourceEvent,
  offsetDays: number,
  athleteId = event.athleteId,
): Prisma.EventCreateInput {
  const base = {
    name: event.name,
    type: event.type,
    ...shiftedDates(event, offsetDays),
    ...(athleteId && { athlete: { connect: { athleteId } } }),
  };

  if (event.training) {
    const {
      eventTrainingId: _id,
      eventId: _eventId,
      relatedActivityId: _activity,
      // The comment thread stays with the original session (it is unique)
      messageThreadId: _thread,
      workout,
      ...training
    } = event.training;
    return {
      ...base,
      training: {
        create: {
          ...training,
          ...(athleteId !== event.athleteId && { estimatedLoad: null }),
          ...(workout && {
            workout: {
              create: mapWorkoutDtoToPrisma({
                steps: mapPrismaWorkoutToDto(workout).steps,
              }),
            },
          }),
        },
      },
    };
  }
  if (event.competition) {
    const {
      eventCompetitionId: _id,
      eventId: _eventId,
      relatedActivityId: _activity,
      ...competition
    } = event.competition;
    return { ...base, competition: { create: competition } };
  }
  if (event.note) {
    const { eventNoteId: _id, eventId: _eventId, ...note } = event.note;
    return { ...base, note: { create: note } };
  }
  return base;
}
