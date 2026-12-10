// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { AthleteCalendarView } from './athlete-calendar-view';

const seen = vi.hoisted(() => ({
  isLoading: undefined as boolean | undefined,
}));
vi.mock('@/api/event', () => ({
  useGetMyEventsQuery: () => ({
    data: [],
    isError: false,
    isPending: false,
    isFetching: true,
  }),
}));
vi.mock('@/components/calendar/calendar', () => ({
  Calendar: ({ isLoading }: { isLoading?: boolean }) => {
    seen.isLoading = isLoading;
    return null;
  },
}));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('athlete calendar', () => {
  it('keeps cached events on screen while they refresh', () => {
    const root = createRoot(document.createElement('div'));
    act(() =>
      root.render(
        <MemoryRouter>
          <AthleteCalendarView athleteId={1} />
        </MemoryRouter>,
      ),
    );
    expect(seen.isLoading).toBe(false);
    act(() => root.unmount());
  });
});
