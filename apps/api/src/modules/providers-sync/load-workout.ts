import type { WorkoutDto } from '@openathlete/shared';

import { mapPrismaWorkoutToDto } from 'src/modules/core/mappers/workout.mapper';

import type { PrismaService } from '../prisma/services/prisma.service';

/** The saved workout with its steps, targets and repeat blocks */
export async function loadWorkout(
  prisma: PrismaService,
  workoutId: number,
): Promise<WorkoutDto> {
  const workout = await prisma.workout.findUnique({
    where: { workoutId },
    include: {
      steps: {
        include: {
          targets: true,
          repeatBlock: {
            include: {
              childSteps: {
                include: { targets: true },
                orderBy: { orderIndex: 'asc' },
              },
            },
          },
        },
        orderBy: { orderIndex: 'asc' },
      },
    },
  });
  if (!workout) throw new Error('Workout not found');
  return mapPrismaWorkoutToDto(workout);
}
