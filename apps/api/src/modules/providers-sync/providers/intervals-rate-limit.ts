import { isAxiosError } from 'axios';

import { ProviderRateLimitError } from '../errors/provider-rate-limit.error';

/** The quota error for a 429 answer, waiting as long as Retry-After asks. */
export function intervalsRateLimit(
  error: unknown,
): ProviderRateLimitError | undefined {
  if (!isAxiosError(error) || error.response?.status !== 429) return undefined;
  const seconds = Number(error.response.headers?.['retry-after']);
  return new ProviderRateLimitError(
    'Intervals.icu',
    seconds > 0 ? seconds * 1000 : undefined,
  );
}
