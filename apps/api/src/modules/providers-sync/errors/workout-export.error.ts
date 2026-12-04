import type {
  WorkoutExportIssueCode,
  WorkoutStepPath,
} from '@openathlete/shared';

/** A workout a device cannot take: only editing the workout fixes it */
export class WorkoutExportError extends Error {
  constructor(
    readonly code: WorkoutExportIssueCode,
    message: string,
    readonly step?: WorkoutStepPath,
  ) {
    super(message);
    this.name = 'WorkoutExportError';
  }
}
