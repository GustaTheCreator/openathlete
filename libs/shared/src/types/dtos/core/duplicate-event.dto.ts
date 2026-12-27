import { z } from 'zod';

export const duplicateEventDtoSchema = z.object({
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  /** Whose calendar gets the copy; the source's athlete when absent */
  athleteId: z.number().int().positive().optional(),
});

export type DuplicateEventDto = z.infer<typeof duplicateEventDtoSchema>;
