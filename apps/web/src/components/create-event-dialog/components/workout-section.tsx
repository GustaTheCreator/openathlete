import { useWorkoutExportCheckQuery } from '@/api/workout-export';

import type { CreateWorkoutStepDto } from '@openathlete/shared';
import { EVENT_TYPE, SPORT_TYPE } from '@openathlete/shared';

import { DeviceCheckPanel } from '../../session-builder/device-check';
import { deviceWarnings } from '../../session-builder/device-warnings';
import { SessionBuilder } from '../../session-builder/session-builder';
import { StrengthBuilder } from '../../strength/strength-builder';
import { isStrengthSport } from '../../strength/strength-sports';
import { WorkoutAthleteContext } from '../../workout/workout-athlete-context';

type WorkoutSectionProps = {
  type: EVENT_TYPE;
  workoutSteps: CreateWorkoutStepDto[];
  setWorkoutSteps: (steps: CreateWorkoutStepDto[]) => void;
  sportValue?: SPORT_TYPE;
  /** The session's athlete; null for a template (the user's own zones) */
  athleteId?: number | null;
  /** Whose devices to check the workout against; null: no one's (template) */
  deviceAthleteId?: number | null;
  /** The saved session being edited */
  eventId?: number;
};

export function WorkoutSection(props: WorkoutSectionProps) {
  if (props.type !== EVENT_TYPE.TRAINING) return null;
  return <TrainingWorkout {...props} />;
}

function TrainingWorkout({
  workoutSteps,
  setWorkoutSteps,
  sportValue,
  athleteId,
  deviceAthleteId,
  eventId,
}: WorkoutSectionProps) {
  const { devices, upToDate } = useWorkoutExportCheckQuery(
    deviceAthleteId && sportValue && workoutSteps.length > 0
      ? {
          athleteId: deviceAthleteId,
          sport: sportValue,
          steps: workoutSteps,
          eventId,
        }
      : null,
  );
  return (
    // Zone pickers and badges inside use the session athlete's zones
    <WorkoutAthleteContext.Provider value={athleteId ?? null}>
      {isStrengthSport(sportValue) ? (
        <StrengthBuilder
          steps={workoutSteps}
          onChange={setWorkoutSteps}
          sport={sportValue!}
        />
      ) : (
        <SessionBuilder
          steps={workoutSteps}
          onChange={setWorkoutSteps}
          sport={sportValue ?? SPORT_TYPE.RUNNING}
          athleteId={athleteId ?? null}
          warnings={upToDate ? deviceWarnings(devices ?? []) : []}
        />
      )}
      {devices && <DeviceCheckPanel devices={devices} />}
    </WorkoutAthleteContext.Provider>
  );
}
