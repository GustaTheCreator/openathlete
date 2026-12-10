// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { MetricsPage } from './metrics';
import { RecordsPage } from './records';
import { StatisticsPage } from './statistics';

const query = vi.hoisted(() => ({
  data: undefined,
  isError: false,
  refetch: vi.fn(),
}));
vi.mock('@/api/athlete', () => ({ useGetMyAthleteQuery: () => query }));
vi.mock('@/views/dashboard', () => ({ MetricsView: () => null }));
vi.mock('@/views/dashboard/records-view', () => ({ RecordsView: () => null }));
vi.mock('@/views/dashboard/statistics-view', () => ({
  StatisticsView: () => null,
}));
vi.mock('@/paraglide/messages', () => ({
  m: new Proxy({}, { get: (_, key) => () => String(key) }),
}));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe.each([
  ['statistics', StatisticsPage],
  ['records', RecordsPage],
  ['metrics', MetricsPage],
])('own %s page', (_, Page) => {
  it('shows a skeleton while loading, and a retry once the athlete fails', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    query.isError = false;
    query.refetch.mockReset();

    act(() => root.render(<Page />));
    expect(container.querySelector('[role="status"]')).not.toBeNull();

    query.isError = true;
    act(() => root.render(<Page key="failed" />));
    expect(container.querySelector('[role="status"]')).toBeNull();
    act(() => container.querySelector('button')!.click());
    expect(query.refetch).toHaveBeenCalledOnce();

    act(() => root.unmount());
  });
});
