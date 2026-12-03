import { z } from 'zod';

export const intervalsOAuthTokenResponseSchema = z.object({
  providerAccountId: z.number(),
  provider: z.literal('INTERVALS_ICU'),
  status: z.string(),
  athleteId: z.number(),
  exportWorkoutsAuthorized: z.boolean().optional(),
});

export type IntervalsOAuthTokenResponseDto = z.infer<
  typeof intervalsOAuthTokenResponseSchema
>;
