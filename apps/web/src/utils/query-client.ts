import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';

import { reportError } from './error-monitoring';

// HTTP failures are reported by the API; what remains is a bug in the client,
// which React Query would otherwise swallow
const reportClientError = (error: unknown) => {
  if (!isAxiosError(error)) reportError(error);
};

/**
 * The app's single React Query cache, shared with the auth provider, which
 * sits outside QueryClientProvider and empties it on logout.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: reportClientError }),
  mutationCache: new MutationCache({ onError: reportClientError }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes - data is considered fresh for 5 minutes
      // Returning to a screen within the hour renders it at once from cache
      gcTime: 60 * 60 * 1000,
      refetchOnWindowFocus: false, // Don't refetch when window regains focus
      refetchOnMount: true, // Stale data is shown and refreshed behind it
      refetchOnReconnect: true, // Refetch when network reconnects
    },
  },
});
