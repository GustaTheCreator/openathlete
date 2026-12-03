import { connectorProviderLabelMap } from '@/utils/label-map/core/connector-provider.label-map';

import type {
  WorkoutExportDevice,
  WorkoutExportIssueCode,
  WorkoutStepPath,
} from '@openathlete/shared';

/** One fault, with every device that refuses the workout for it */
export interface DeviceWarning {
  code: WorkoutExportIssueCode;
  step?: WorkoutStepPath;
  devices: string;
}

export const deviceNames = (devices: WorkoutExportDevice[]) =>
  devices.map((d) => connectorProviderLabelMap[d.provider]).join(', ');

export function deviceWarnings(
  devices: WorkoutExportDevice[],
): DeviceWarning[] {
  const groups = new Map<string, WorkoutExportDevice[]>();
  for (const device of devices) {
    if (!device.issue) continue;
    const key = JSON.stringify(device.issue);
    groups.set(key, [...(groups.get(key) ?? []), device]);
  }
  return [...groups.values()].map((group) => ({
    code: group[0].issue!.code,
    step: group[0].issue!.step,
    devices: deviceNames(group),
  }));
}
