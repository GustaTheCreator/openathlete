import client, { routes } from '@/utils/axios';

import {
  type CheckWorkoutExportDto,
  checkWorkoutExportResponseSchema,
} from '@openathlete/shared';

export class WorkoutExportAPI {
  /** Which connected devices would take this workout, before it is saved */
  static async check(body: CheckWorkoutExportDto) {
    const res = await client.post(routes.workoutExport.check, body);
    return checkWorkoutExportResponseSchema.parse(res.data);
  }
}
