// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CreateWorkoutStepDto } from '@openathlete/shared';
import {
  EVENT_TYPE,
  SPORT_TYPE,
  WORKOUT_DURATION_TYPE,
  WORKOUT_STEP_TYPE,
} from '@openathlete/shared';

import { WorkoutSection } from './workout-section';

const mocks = vi.hoisted(() => ({ check: vi.fn() }));

vi.mock('@/api/workout-export/workout-export.api', () => ({
  WorkoutExportAPI: { check: mocks.check },
}));
vi.mock('@/api/athlete', () => ({
  useGetMyAthleteQuery: () => ({ data: { athleteId: 9 } }),
}));
vi.mock('@/api/metric/metric.hooks', () => ({
  useGetLatestMetricsQuery: () => ({ data: undefined }),
}));
vi.mock('@/hooks/use-training-zones', () => ({
  useAthleteTrainingZones: () => ({ zones: [] }),
}));
vi.mock('@/paraglide/runtime', () => ({ getLocale: () => 'en' }));
vi.mock('@/paraglide/messages', () => ({
  m: new Proxy({}, { get: (_, key: string) => () => key }) as Record<
    string,
    () => string
  >,
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView = () => {};

const step: CreateWorkoutStepDto = {
  stepType: WORKOUT_STEP_TYPE.STEADY,
  durationType: WORKOUT_DURATION_TYPE.TIME,
  durationValue: 600,
  targets: [],
};
const steps = [step, step];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
  mocks.check.mockReset();
});

async function render(deviceAthleteId: number | null) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <WorkoutSection
          type={EVENT_TYPE.TRAINING}
          workoutSteps={steps}
          setWorkoutSteps={() => {}}
          sportValue={SPORT_TYPE.CYCLING}
          athleteId={9}
          deviceAthleteId={deviceAthleteId}
        />
      </QueryClientProvider>,
    );
  });
  await act(() => vi.advanceTimersByTimeAsync(600));
}

describe('WorkoutSection device check', () => {
  it('marks the refused step and opens its target editor in one click', async () => {
    mocks.check.mockResolvedValue({
      devices: [
        {
          provider: 'WAHOO',
          status: 'rejected',
          issue: { code: 'missing_target', step: { stepIndex: 1 } },
          lastFailure: null,
        },
      ],
    });
    await render(9);

    const rows = container.querySelectorAll('[data-step-row]');
    expect(
      rows[0].parentElement!.querySelector('[data-step-warning]'),
    ).toBeNull();
    const warning = rows[1].parentElement!.querySelector<HTMLElement>(
      '[data-step-warning="missing_target"]',
    )!;
    expect(warning.textContent).toContain('Wahoo');
    expect(
      container.querySelector('[data-device-check]')?.textContent,
    ).toContain('device_issue_missing_target');

    await act(async () => warning.querySelector('button')!.click());
    expect(
      document.querySelector('input[placeholder="builder_target_placeholder"]'),
    ).not.toBeNull();
  });

  it('checks nothing for a template', async () => {
    await render(null);
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it('stays silent when the check fails', async () => {
    mocks.check.mockRejectedValue(new Error('offline'));
    await render(9);
    expect(container.querySelector('[data-device-check]')).toBeNull();
  });
});
