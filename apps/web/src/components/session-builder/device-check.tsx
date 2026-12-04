import { Button } from '@/components/ui/button';
import { m } from '@/paraglide/messages';

import type {
  WorkoutExportDevice,
  WorkoutExportIssueCode,
  WorkoutStepPath,
} from '@openathlete/shared';

import {
  type DeviceWarning,
  deviceNames,
  deviceWarnings,
} from './device-warnings';

const REASONS: Record<WorkoutExportIssueCode, () => string> = {
  empty_workout: () => m.device_issue_empty_workout(),
  too_many_steps: () => m.device_issue_too_many_steps(),
  invalid_repeat: () => m.device_issue_invalid_repeat(),
  missing_duration: () => m.device_issue_missing_duration(),
  unsupported_duration: () => m.device_issue_unsupported_duration(),
  unestimated_duration: () => m.device_issue_unestimated_duration(),
  missing_target: () => m.device_issue_missing_target(),
  missing_metric: () => m.device_issue_missing_metric(),
  unsupported_target: () => m.device_issue_unsupported_target(),
  invalid_target_range: () => m.device_issue_invalid_target_range(),
  absolute_heart_rate: () => m.device_issue_absolute_heart_rate(),
  mixed_targets: () => m.device_issue_mixed_targets(),
  cadence_without_target: () => m.device_issue_cadence_without_target(),
};

function placeOf({ stepIndex, childIndex }: WorkoutStepPath): string {
  return childIndex === undefined
    ? m.device_check_step({ step: stepIndex + 1 })
    : m.device_check_repeat_step({
        step: stepIndex + 1,
        child: childIndex + 1,
      });
}

/** What the athlete's connected devices will do with this session */
export function DeviceCheckPanel({
  devices,
}: {
  devices: WorkoutExportDevice[];
}) {
  if (devices.length === 0) return null;
  const ready = devices.filter((d) => d.status === 'ready');
  const notSent = devices.filter((d) => d.status === 'not_sent');
  return (
    <div
      className="space-y-1 rounded-xl border bg-card p-3 text-sm"
      role="status"
      data-device-check
    >
      {deviceWarnings(devices).map((warning) => (
        <p
          key={JSON.stringify(warning)}
          className="text-destructive-foreground"
        >
          <span className="font-medium">
            {m.device_check_rejected({ devices: warning.devices })}
          </span>{' '}
          {warning.step ? `${placeOf(warning.step)}: ` : ''}
          {REASONS[warning.code]()}
        </p>
      ))}
      {ready.length > 0 && (
        <p className="text-muted-foreground">
          {m.device_check_ready({ devices: deviceNames(ready) })}
        </p>
      )}
      {notSent.length > 0 && (
        <p className="text-muted-foreground">
          {m.device_check_not_sent({ devices: deviceNames(notSent) })}
        </p>
      )}
      {devices.map((device) =>
        device.lastFailure ? (
          <p key={device.provider} className="text-destructive-foreground">
            {m.device_check_failed({ devices: deviceNames([device]) })}{' '}
            {device.lastFailure.code
              ? REASONS[device.lastFailure.code]()
              : null}
          </p>
        ) : null,
      )}
    </div>
  );
}

/** The faults of one step, under its row */
export function StepWarnings({
  warnings,
  onAddTarget,
}: {
  warnings: DeviceWarning[];
  onAddTarget: () => void;
}) {
  return warnings.map((warning) => (
    <div
      key={warning.code}
      className="flex flex-wrap items-center gap-2 px-2 pt-1 text-xs text-destructive-foreground"
      data-step-warning={warning.code}
    >
      <span className="min-w-0">
        {warning.devices}: {REASONS[warning.code]()}
      </span>
      {warning.code === 'missing_target' && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 text-xs text-foreground"
          onClick={onAddTarget}
        >
          {m.device_check_add_target()}
        </Button>
      )}
    </div>
  ));
}
