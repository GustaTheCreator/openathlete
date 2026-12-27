import {
  MutationOptions,
  QueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { CopyEventsDto, Event, ShiftEventsDto } from '@openathlete/shared';

import {
  invalidateTrainingLoadQueries,
  trainingLoadKeys,
} from '../training-load/training-load.keys';
import { EventAPI } from './event.api';
import { eventKeys } from './event.keys';
import {
  EventInsertion,
  EventsSnapshot,
  confirmInsertedEvent,
  insertEventInCache,
  isPlanned,
  linkActivityInEvents,
  restoreCachedEvents,
  shiftEventsInCache,
  unlinkActivityInEvents,
  updateCachedEvents,
} from './events.cache';

export const useCreateEventMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.createEvent>>,
    Error,
    Parameters<typeof EventAPI.createEvent>[0],
    EventInsertion
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation<
    Awaited<ReturnType<typeof EventAPI.createEvent>>,
    Error,
    Parameters<typeof EventAPI.createEvent>[0],
    EventInsertion
  >({
    ...opt,
    mutationFn: EventAPI.createEvent,
    onMutate: (variables) =>
      insertEventInCache(
        queryClient,
        () => variables as Omit<Event, 'eventId'>,
      ),
    onError: (error, variables, insertion, context) => {
      restoreCachedEvents(queryClient, insertion);
      opt?.onError?.(error, variables, insertion, context);
    },
    onSuccess: (data, variables, insertion, context) => {
      confirmInsertedEvent(queryClient, insertion, data);
      opt?.onSuccess?.(data, variables, insertion, context);
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

export const useUpdateEventMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.updateEvent>>,
    Error,
    Parameters<typeof EventAPI.updateEvent>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.updateEvent,
    onMutate: async (variables) => {
      // Cancel any outgoing refetches to avoid overwriting optimistic update (non-blocking)
      queryClient.cancelQueries({
        queryKey: [eventKeys.getMyEvents],
      });
      queryClient.cancelQueries({
        queryKey: [eventKeys.getEvent, variables.eventId],
      });

      // Snapshot all previous query states for rollback
      const previousQueries = new Map();
      queryClient
        .getQueriesData({ queryKey: [eventKeys.getMyEvents] })
        .forEach(([queryKey, data]) => {
          previousQueries.set(queryKey, data);
        });

      const previousEvent = queryClient.getQueryData<Event>([
        eventKeys.getEvent,
        variables.eventId,
      ]);

      // Optimistically update all getMyEvents queries (they can have different params)
      // This happens synchronously for instant UI feedback
      queryClient.setQueriesData<Event[]>(
        { queryKey: [eventKeys.getMyEvents] },
        (old) => {
          if (!old) return old;
          const updateIndex = old.findIndex(
            (e) => e.eventId === variables.eventId,
          );

          if (updateIndex === -1) return old;

          const updatedEvents = [...old];
          updatedEvents[updateIndex] = {
            ...updatedEvents[updateIndex],
            ...variables.body,
            // Ensure dates are properly converted
            startDate: variables.body.startDate
              ? new Date(variables.body.startDate)
              : updatedEvents[updateIndex].startDate,
            endDate: variables.body.endDate
              ? new Date(variables.body.endDate)
              : updatedEvents[updateIndex].endDate,
          } as Event;
          return updatedEvents;
        },
      );

      // Optimistically update the single event query if it exists
      if (previousEvent) {
        queryClient.setQueryData<Event>(
          [eventKeys.getEvent, variables.eventId],
          (old) => {
            if (!old) return old;
            return {
              ...old,
              ...variables.body,
              startDate: variables.body.startDate
                ? new Date(variables.body.startDate)
                : old.startDate,
              endDate: variables.body.endDate
                ? new Date(variables.body.endDate)
                : old.endDate,
            } as Event;
          },
        );
      }

      // Return context with previous values for rollback
      return { previousQueries, previousEvent };
    },
    onError: (_error, variables, context) => {
      // Rollback on error - restore all previous query states
      if (context?.previousQueries) {
        context.previousQueries.forEach((data, queryKey) => {
          queryClient.setQueryData(queryKey, data);
        });
      }
      if (context?.previousEvent) {
        queryClient.setQueryData(
          [eventKeys.getEvent, variables.eventId],
          context.previousEvent,
        );
      }
      // User's onError will be called via the spread ...opt
    },
    onSuccess: (data, variables, onMutateResult, context) => {
      opt?.onSuccess?.(data, variables, onMutateResult, context);
      // Invalidate event queries - this will also invalidate workouts since they're part of events
      // Using resetQueries to completely expire the cache and force a fresh fetch
      queryClient.resetQueries({
        queryKey: [eventKeys.getEvent, variables.eventId],
      });
      queryClient.invalidateQueries({
        queryKey: [eventKeys.getMyEvents],
      });
      // Invalidate training load queries when RPE is updated (affects Foster RPE calculation)
      invalidateTrainingLoadQueries(queryClient);
      // Also invalidate the specific activity training loads query
      queryClient.invalidateQueries({
        queryKey: [
          trainingLoadKeys.getActivityTrainingLoads,
          variables.eventId,
        ],
      });
    },
  });
};

export const useGetMyEventsQuery = (
  isCoach?: boolean,
  athleteId?: number,
  startDate?: Date,
  endDate?: Date,
  opt?: QueryOptions<Awaited<ReturnType<typeof EventAPI.getMyEvents>>>,
) =>
  useQuery({
    ...opt,
    queryFn: () => EventAPI.getMyEvents(isCoach, athleteId, startDate, endDate),
    queryKey: [eventKeys.getMyEvents, isCoach, athleteId, startDate, endDate],
  });

/**
 * A season's sessions, races and activities, in short. Always refetched on
 * mount: other views change events without updating these.
 */
export const useSeasonEventsQuery = (
  startDate: Date,
  endDate: Date,
  athleteId?: number,
) =>
  useQuery({
    queryKey: [
      eventKeys.getSeasonEvents,
      startDate.toISOString(),
      endDate.toISOString(),
      athleteId,
    ],
    queryFn: () => EventAPI.getSeasonEvents(startDate, endDate, athleteId),
    enabled: Boolean(athleteId),
    staleTime: 0,
  });

export const useGetUpcomingCompetitionsQuery = (
  isCoach?: boolean,
  athleteId?: number,
  opt?: QueryOptions<
    Awaited<ReturnType<typeof EventAPI.getUpcomingCompetitions>>
  >,
) =>
  useQuery({
    ...opt,
    queryFn: () => EventAPI.getUpcomingCompetitions(isCoach, athleteId),
    queryKey: [eventKeys.getUpcomingCompetitions, isCoach, athleteId],
  });

export const useSearchActivitiesQuery = (q: string, enabled: boolean) =>
  useQuery({
    enabled,
    queryFn: () => EventAPI.searchActivities(q),
    queryKey: [eventKeys.searchActivities, q],
    placeholderData: (previous) => previous,
  });

export const useGetEventQuery = (
  eventId: number,
  opt?: QueryOptions<Awaited<ReturnType<typeof EventAPI.getEvent>>>,
) =>
  useQuery({
    ...opt,
    queryFn: () => EventAPI.getEvent(eventId),
    queryKey: [eventKeys.getEvent, eventId],
  });

export const useGetEventStreamQuery = (
  eventId: number,
  resolution: number,
  keys?: string[],
  enabled?: boolean,
) =>
  useQuery({
    queryFn: () => EventAPI.getEventStream(eventId, resolution, keys),
    queryKey: [eventKeys.getEventStream, eventId, resolution, keys],
    enabled,
  });

export const useGetEventWeatherQuery = (
  eventId: number,
  opt?: QueryOptions<Awaited<ReturnType<typeof EventAPI.getEventWeather>>>,
) =>
  useQuery({
    ...opt,
    queryFn: () => EventAPI.getEventWeather(eventId),
    queryKey: [eventKeys.getEventWeather, eventId],
  });

export const useGetEventNormalizationQuery = (
  eventId: number,
  opt?: QueryOptions<
    Awaited<ReturnType<typeof EventAPI.getEventNormalization>>
  >,
) =>
  useQuery({
    ...opt,
    queryFn: () => EventAPI.getEventNormalization(eventId),
    queryKey: [eventKeys.getEventNormalization, eventId],
  });

export const useDeleteEventMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.deleteEvent>>,
    Error,
    Parameters<typeof EventAPI.deleteEvent>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.deleteEvent,
    onMutate: async (variables) => {
      // Cancel any outgoing refetches to avoid overwriting optimistic update
      queryClient.cancelQueries({
        queryKey: [eventKeys.getMyEvents],
      });
      queryClient.cancelQueries({
        queryKey: [eventKeys.getEvent, variables],
      });

      // Snapshot all previous query states for rollback
      const previousQueries = new Map();
      queryClient
        .getQueriesData({ queryKey: [eventKeys.getMyEvents] })
        .forEach(([queryKey, data]) => {
          previousQueries.set(queryKey, data);
        });

      const previousEvent = queryClient.getQueryData<Event>([
        eventKeys.getEvent,
        variables,
      ]);

      // Optimistically remove the event from all getMyEvents queries
      queryClient.setQueriesData<Event[]>(
        { queryKey: [eventKeys.getMyEvents] },
        (old) => {
          if (!old) return old;
          return old.filter((e) => e.eventId !== variables);
        },
      );

      // Optimistically remove the single event query if it exists
      if (previousEvent) {
        queryClient.removeQueries({
          queryKey: [eventKeys.getEvent, variables],
        });
      }

      // Return context with previous values for rollback
      return { previousQueries, previousEvent };
    },
    onError: (_error, variables, context) => {
      // Rollback on error - restore all previous query states
      if (context?.previousQueries) {
        context.previousQueries.forEach((data, queryKey) => {
          queryClient.setQueryData(queryKey, data);
        });
      }
      if (context?.previousEvent) {
        queryClient.setQueryData(
          [eventKeys.getEvent, variables],
          context.previousEvent,
        );
      }
      // User's onError will be called via the spread ...opt
    },
    onSuccess: (data, variables, onMutateResult, context) => {
      if (opt?.onSuccess)
        opt.onSuccess(data, variables, onMutateResult, context);
      // Invalidate to ensure we have the correct server data
      queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

/** Links an activity to a session, shown at once in the calendar */
export const useSetRelatedActivityMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.setRelatedActivity>>,
    Error,
    Parameters<typeof EventAPI.setRelatedActivity>[0],
    EventsSnapshot
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.setRelatedActivity,
    onMutate: ({ eventId, activityId }) =>
      updateCachedEvents(queryClient, (events) =>
        linkActivityInEvents(events, eventId, activityId),
      ),
    onError: (error, variables, snapshot, context) => {
      restoreCachedEvents(queryClient, snapshot);
      opt?.onError?.(error, variables, snapshot, context);
    },
    onSettled: (data, error, variables, snapshot, context) => {
      opt?.onSettled?.(data, error, variables, snapshot, context);
      queryClient.invalidateQueries({
        queryKey: [eventKeys.getEvent, variables.eventId],
      });
      queryClient.invalidateQueries({
        queryKey: [eventKeys.getMyEvents],
      });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

/** Unlinks the activity of a session, shown at once in the calendar */
export const useUnsetRelatedActivityMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.unsetRelatedActivity>>,
    Error,
    Parameters<typeof EventAPI.unsetRelatedActivity>[0],
    EventsSnapshot
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.unsetRelatedActivity,
    onMutate: (eventId) =>
      updateCachedEvents(queryClient, (events) =>
        unlinkActivityInEvents(events, eventId),
      ),
    onError: (error, variables, snapshot, context) => {
      restoreCachedEvents(queryClient, snapshot);
      opt?.onError?.(error, variables, snapshot, context);
    },
    onSettled: (data, error, variables, snapshot, context) => {
      opt?.onSettled?.(data, error, variables, snapshot, context);
      queryClient.invalidateQueries({
        queryKey: [eventKeys.getEvent, variables],
      });
      queryClient.invalidateQueries({
        queryKey: [eventKeys.getMyEvents],
      });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

export const useGetMyIcalCalendarSecretQuery = (
  opt?: QueryOptions<
    Awaited<ReturnType<typeof EventAPI.getMyIcalCalendarSecret>>
  >,
) =>
  useQuery({
    ...opt,
    queryFn: EventAPI.getMyIcalCalendarSecret,
    queryKey: [eventKeys.getMyIcalCalendarSecret],
  });

/** Edits an occurrence of a series and the following ones */
export const useUpdateEventSeriesMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.updateEventSeries>>,
    Error,
    Parameters<typeof EventAPI.updateEventSeries>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.updateEventSeries,
    onSettled: (data, error, variables, onMutateResult, context) => {
      opt?.onSettled?.(data, error, variables, onMutateResult, context);
      queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
      queryClient.invalidateQueries({ queryKey: [eventKeys.getEvent] });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

/** Deletes an occurrence of a series and the following ones */
export const useDeleteEventSeriesMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.deleteEventSeries>>,
    Error,
    Event['eventId']
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.deleteEventSeries,
    onSettled: (data, error, variables, onMutateResult, context) => {
      opt?.onSettled?.(data, error, variables, onMutateResult, context);
      queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

/** Copies planned events by whole days (week actions) */
export const useCopyEventsMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.copyEvents>>,
    Error,
    CopyEventsDto
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.copyEvents,
    onSettled: (data, error, variables, onMutateResult, context) => {
      opt?.onSettled?.(data, error, variables, onMutateResult, context);
      queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

/** Moves planned events by whole days, shown at once in the calendar */
export const useMoveEventsMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.moveEvents>>,
    Error,
    ShiftEventsDto,
    EventsSnapshot
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.moveEvents,
    onMutate: ({ eventIds, offsetDays }) =>
      updateCachedEvents(queryClient, (events) =>
        shiftEventsInCache(events, eventIds, offsetDays),
      ),
    onError: (error, variables, snapshot, context) => {
      restoreCachedEvents(queryClient, snapshot);
      opt?.onError?.(error, variables, snapshot, context);
    },
    onSettled: (data, error, variables, snapshot, context) => {
      opt?.onSettled?.(data, error, variables, snapshot, context);
      queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

export const useRegenerateIcalCalendarSecretMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.regenerateMyIcalCalendarSecret>>,
    Error,
    void
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.regenerateMyIcalCalendarSecret,
    onSuccess: (token, variables, onMutateResult, context) => {
      queryClient.setQueryData([eventKeys.getMyIcalCalendarSecret], token);
      opt?.onSuccess?.(token, variables, onMutateResult, context);
    },
  });
};

export const useDuplicateEventMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.duplicateEvent>>,
    Error,
    Parameters<typeof EventAPI.duplicateEvent>[0],
    EventInsertion
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.duplicateEvent,
    onMutate: ({ eventId, body }) =>
      insertEventInCache(queryClient, (cached) => {
        const source = cached.find((event) => event.eventId === eventId);
        if (!source) return undefined;
        return {
          ...source,
          ...body,
          // A copy of a done session is still to do
          ...(isPlanned(source) && {
            relatedActivity: undefined,
            relatedActivityId: null,
          }),
        } as Event;
      }),
    onError: (error, variables, insertion, context) => {
      restoreCachedEvents(queryClient, insertion);
      opt?.onError?.(error, variables, insertion, context);
    },
    onSuccess: (data, variables, insertion, context) => {
      confirmInsertedEvent(queryClient, insertion, data);
      opt?.onSuccess?.(data, variables, insertion, context);
      invalidateTrainingLoadQueries(queryClient);
    },
  });
};

/**
 * After a correction the activity, its stream and its place in the
 * calendar change at once; records and load follow once it is processed.
 */
function invalidateCorrectedActivity(
  queryClient: ReturnType<typeof useQueryClient>,
  eventId: Event['eventId'],
) {
  queryClient.invalidateQueries({ queryKey: [eventKeys.getEvent, eventId] });
  queryClient.invalidateQueries({
    queryKey: [eventKeys.getEventStream, eventId],
  });
  queryClient.invalidateQueries({
    queryKey: [eventKeys.getEventNormalization, eventId],
  });
  queryClient.invalidateQueries({ queryKey: [eventKeys.getMyEvents] });
}

export const useAddActivityCorrectionMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.addActivityCorrection>>,
    Error,
    Parameters<typeof EventAPI.addActivityCorrection>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.addActivityCorrection,
    onSuccess: (...args) => {
      invalidateCorrectedActivity(queryClient, args[1].eventId);
      opt?.onSuccess?.(...args);
    },
  });
};

export const useRemoveActivityCorrectionMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventAPI.removeActivityCorrection>>,
    Error,
    Parameters<typeof EventAPI.removeActivityCorrection>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventAPI.removeActivityCorrection,
    onSuccess: (...args) => {
      invalidateCorrectedActivity(queryClient, args[1].eventId);
      opt?.onSuccess?.(...args);
    },
  });
};
