import { QueryClient, QueryKey } from '@tanstack/react-query';
import { addDays } from 'date-fns';

import { EVENT_TYPE, Event } from '@openathlete/shared';

import { athleteKeys } from '../athlete/athlete.keys';
import { eventKeys } from './event.keys';

export const isPlanned = (event: Event) =>
  event.type === EVENT_TYPE.TRAINING || event.type === EVENT_TYPE.COMPETITION;

/**
 * Cached events once the activity is linked to the session, as the API does
 * it: an activity belongs to a single session, so it leaves any other one.
 * Unchanged when the activity is not in this list.
 */
export function linkActivityInEvents(
  events: Event[],
  sessionId: Event['eventId'],
  activityId: Event['eventId'],
): Event[] {
  const activity = events.find(
    (event) =>
      event.type === EVENT_TYPE.ACTIVITY && event.eventId === activityId,
  );
  if (!activity || activity.type !== EVENT_TYPE.ACTIVITY) return events;

  return events.map((event) => {
    if (!isPlanned(event)) return event;
    if (event.eventId === sessionId) {
      return {
        ...event,
        relatedActivity: activity,
        relatedActivityId: activity.eventActivityId,
      };
    }
    if (event.relatedActivity?.eventId === activityId) {
      return { ...event, relatedActivity: undefined, relatedActivityId: null };
    }
    return event;
  });
}

/** Cached events once the session's activity is unlinked */
export function unlinkActivityInEvents(
  events: Event[],
  sessionId: Event['eventId'],
): Event[] {
  return events.map((event) =>
    isPlanned(event) && event.eventId === sessionId
      ? { ...event, relatedActivity: undefined, relatedActivityId: null }
      : event,
  );
}

/**
 * Cached events once moved by `offsetDays` calendar days, at the same local
 * time, as the API moves them.
 */
export function shiftEventsInCache(
  events: Event[],
  eventIds: Event['eventId'][],
  offsetDays: number,
): Event[] {
  const moving = new Set(eventIds);
  return events.map((event) =>
    moving.has(event.eventId)
      ? {
          ...event,
          startDate: addDays(event.startDate, offsetDays),
          endDate: addDays(event.endDate, offsetDays),
        }
      : event,
  );
}

export type EventsSnapshot = {
  previousEvents: [QueryKey, Event[] | undefined][];
};

/**
 * Applies a change to every cached list of events at once, and returns them
 * as they were, to roll back if the request fails.
 */
export async function updateCachedEvents(
  queryClient: QueryClient,
  update: (events: Event[]) => Event[],
): Promise<EventsSnapshot> {
  await queryClient.cancelQueries({ queryKey: [eventKeys.getMyEvents] });
  const previousEvents = queryClient.getQueriesData<Event[]>({
    queryKey: [eventKeys.getMyEvents],
  });
  queryClient.setQueriesData<Event[]>(
    { queryKey: [eventKeys.getMyEvents] },
    (events) => events && update(events),
  );
  return { previousEvents };
}

export function restoreCachedEvents(
  queryClient: QueryClient,
  snapshot: EventsSnapshot | undefined,
) {
  snapshot?.previousEvents.forEach(([queryKey, events]) =>
    queryClient.setQueryData(queryKey, events),
  );
}

/** Whether a cached list is of the event's athlete; undefined when unknown */
function eventMatchesQueryScope(
  event: Event,
  queryKey: QueryKey,
  queryClient: QueryClient,
): boolean | undefined {
  if (queryKey[1] === true) {
    const queryAthleteId = queryKey[2];
    if (typeof queryAthleteId === 'number') {
      return event.athleteId === queryAthleteId;
    }
    const coachedAthletes = queryClient.getQueryData<{ athleteId: number }[]>([
      athleteKeys.getCoachedAthletes,
    ]);
    return coachedAthletes?.some(
      (athlete) => athlete.athleteId === event.athleteId,
    );
  }

  const myAthlete = queryClient.getQueryData<{ athleteId: number }>([
    athleteKeys.getMyAthlete,
  ]);
  return myAthlete ? event.athleteId === myAthlete.athleteId : undefined;
}

function eventOverlapsQueryRange(event: Event, queryKey: QueryKey): boolean {
  const startDate = queryKey[3] as Date | undefined;
  const endDate = queryKey[4] as Date | undefined;
  return (
    (!startDate || event.endDate >= startDate) &&
    (!endDate || event.startDate <= endDate)
  );
}

/** An event shown before the server answers, under a temporary id */
export type EventInsertion = EventsSnapshot & { tempId: number };

/**
 * Puts the event in the cached lists of its athlete and dates, and takes it
 * out of the others. A list still loading stays so: one event is not a list.
 */
function placeEvent(
  queryClient: QueryClient,
  event: Event,
  replacedId: number,
) {
  queryClient
    .getQueriesData<Event[]>({ queryKey: [eventKeys.getMyEvents] })
    .forEach(([queryKey, events]) => {
      if (!events) return;
      const others = events.filter(
        ({ eventId }) => eventId !== replacedId && eventId !== event.eventId,
      );
      const belongs =
        eventMatchesQueryScope(event, queryKey, queryClient) === true &&
        eventOverlapsQueryRange(event, queryKey);
      if (belongs || others.length !== events.length) {
        queryClient.setQueryData(
          queryKey,
          belongs ? [...others, event] : others,
        );
      }
    });
}

/** Shows at once the event `draft` makes, given every cached event */
export async function insertEventInCache(
  queryClient: QueryClient,
  draft: (cached: Event[]) => Omit<Event, 'eventId'> | undefined,
): Promise<EventInsertion> {
  const snapshot = await updateCachedEvents(queryClient, (events) => events);
  // Negative: never a real id
  const tempId = -(Date.now() % 1_000_000) - 1;
  const event = draft(
    snapshot.previousEvents.flatMap(([, events]) => events ?? []),
  );
  if (event) {
    placeEvent(
      queryClient,
      {
        ...event,
        eventId: tempId,
        startDate: new Date(event.startDate),
        endDate: new Date(event.endDate),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Event,
      tempId,
    );
  }
  return { ...snapshot, tempId };
}

/**
 * Replaces the temporary event by the saved one, then refetches: inserting
 * cancelled the lists that were loading.
 */
export function confirmInsertedEvent(
  queryClient: QueryClient,
  insertion: EventInsertion | undefined,
  event: Event,
) {
  placeEvent(queryClient, event, insertion?.tempId ?? event.eventId);
  queryClient.setQueryData<Event>([eventKeys.getEvent, event.eventId], event);
  queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
}
