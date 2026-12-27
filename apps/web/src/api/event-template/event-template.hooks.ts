import {
  MutationOptions,
  QueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { Event, EventTemplate } from '@openathlete/shared';

import { eventTemplateFolderKeys } from '../event-template-folder/event-template-folder.keys';
import {
  EventInsertion,
  confirmInsertedEvent,
  insertEventInCache,
  restoreCachedEvents,
} from '../event/events.cache';
import { invalidateTrainingLoadQueries } from '../training-load/training-load.keys';
import { EventTemplateAPI } from './event-template.api';
import { eventTemplateKeys } from './event-template.keys';

// Extended mutation parameters that include template for optimistic updates
type UseEventTemplateMutationVariables = Parameters<
  typeof EventTemplateAPI.useEventTemplate
>[0] & {
  template?: EventTemplate;
};

export const useCreateEventTemplateMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventTemplateAPI.createEventTemplate>>,
    Error,
    Parameters<typeof EventTemplateAPI.createEventTemplate>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventTemplateAPI.createEventTemplate,
    onSuccess: (data, variables, onMutateResult, context) => {
      if (opt?.onSuccess)
        opt.onSuccess(data, variables, onMutateResult, context);
      queryClient.invalidateQueries({
        queryKey: [eventTemplateKeys.getMyEventTemplates],
      });
    },
  });
};

export const useGetMyEventTemplatesQuery = (
  search?: string,
  opt?: QueryOptions<
    Awaited<ReturnType<typeof EventTemplateAPI.getMyEventTemplates>>
  >,
) =>
  useQuery({
    ...opt,
    queryFn: () => EventTemplateAPI.getMyEventTemplates(search),
    queryKey: [eventTemplateKeys.getMyEventTemplates, search],
  });

export const useUpdateEventTemplateMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventTemplateAPI.updateEventTemplate>>,
    Error,
    Parameters<typeof EventTemplateAPI.updateEventTemplate>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventTemplateAPI.updateEventTemplate,
    onSuccess: (data, variables, onMutateResult, context) => {
      if (opt?.onSuccess)
        opt.onSuccess(data, variables, onMutateResult, context);
      queryClient.invalidateQueries({
        queryKey: [eventTemplateKeys.getMyEventTemplates],
      });
    },
  });
};

export const useDeleteEventTemplateMutation = (
  opt?: MutationOptions<
    Awaited<ReturnType<typeof EventTemplateAPI.deleteEventTemplate>>,
    Error,
    Parameters<typeof EventTemplateAPI.deleteEventTemplate>[0]
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    ...opt,
    mutationFn: EventTemplateAPI.deleteEventTemplate,
    onSuccess: (data, variables, onMutateResult, context) => {
      if (opt?.onSuccess)
        opt.onSuccess(data, variables, onMutateResult, context);
      queryClient.invalidateQueries({
        queryKey: [eventTemplateKeys.getMyEventTemplates],
      });
      queryClient.invalidateQueries({
        queryKey: [eventTemplateFolderKeys.getMyFolders],
      });
    },
  });
};

export const useUseEventTemplateMutation = (
  opt?: MutationOptions<
    Event,
    Error,
    UseEventTemplateMutationVariables,
    EventInsertion
  >,
) => {
  const queryClient = useQueryClient();
  return useMutation<
    Event,
    Error,
    UseEventTemplateMutationVariables,
    EventInsertion
  >({
    ...opt,
    mutationFn: ({ template: _template, ...rest }) =>
      // eslint-disable-next-line react-hooks/rules-of-hooks
      EventTemplateAPI.useEventTemplate(rest),
    onMutate: ({ template, body }) =>
      insertEventInCache(
        queryClient,
        () =>
          template?.event && {
            ...template.event,
            startDate: body.startDate,
            endDate: body.endDate,
            athleteId: body.athleteId ?? template.event.athleteId,
          },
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
