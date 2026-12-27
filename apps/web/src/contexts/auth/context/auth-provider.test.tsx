// @vitest-environment jsdom
import { queryClient } from '@/utils/query-client';
import { AxiosError } from 'axios';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthContext } from '../hooks';
import { AuthConsumer } from './auth-consumer';
import { AuthProvider } from './auth-provider';

const api = vi.hoisted(() => ({ getMe: vi.fn() }));
vi.mock('@/api/user', () => ({ UserAPI: api }));
vi.mock('@/utils/push-notifications', () => ({
  initializePushNotifications: () => Promise.resolve(),
  sendPendingTokenIfAny: () => undefined,
}));
// The real one sends a request that can outlive the test
vi.mock('@/utils/time-zone', () => ({ saveTimeZone: () => undefined }));
vi.mock('posthog-js', () => ({
  default: { identify: vi.fn(), capture: vi.fn(), reset: vi.fn() },
}));
vi.mock('@/paraglide/messages', () => ({
  m: new Proxy({}, { get: (_, key) => () => String(key) }),
}));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const offline = () =>
  new AxiosError('Network Error', AxiosError.ERR_NETWORK, undefined);
const user = { userId: 1, roles: ['ATHLETE'], language: 'EN' };

describe('auth start without a connection', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    api.getMe.mockReset();
    localStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });
  const start = () =>
    act(async () =>
      root.render(
        <AuthProvider>
          <AuthConsumer>
            <p>app</p>
          </AuthConsumer>
        </AuthProvider>,
      ),
    );
  const text = () => container.textContent ?? '';

  it('shows the offline screen instead of signing out, and retries', async () => {
    api.getMe.mockRejectedValueOnce(offline()).mockResolvedValue(user);
    await start();
    expect(text()).toContain('offline_title');
    expect(text()).not.toContain('app');

    await act(async () => container.querySelector('button')!.click());
    expect(text()).toBe('app');
  });

  it('retries by itself once back online', async () => {
    api.getMe.mockRejectedValueOnce(offline()).mockResolvedValue(user);
    await start();
    expect(text()).toContain('offline_title');

    await act(async () => window.dispatchEvent(new Event('online')));
    expect(text()).toBe('app');
  });

  it('still treats an answered failure as signed out', async () => {
    api.getMe.mockRejectedValue(
      new AxiosError(
        'Unauthorized',
        AxiosError.ERR_BAD_REQUEST,
        undefined,
        null,
        {
          status: 401,
          statusText: '',
          data: {},
          headers: {},
          config: {} as never,
        },
      ),
    );
    await start();
    expect(text()).toBe('app');
  });

  it('drops cached data when another account signs in', async () => {
    let signIn: () => Promise<void> = async () => {};
    function Probe() {
      signIn = useAuthContext().initialize;
      return null;
    }
    api.getMe.mockResolvedValue(user);
    await act(async () =>
      root.render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      ),
    );

    queryClient.setQueryData(['events'], ['private']);
    localStorage.setItem('chat', 'private');
    await act(() => signIn());
    expect(queryClient.getQueryData(['events'])).toEqual(['private']);

    // An expired session leaves the cache behind; the next login is someone else
    api.getMe.mockResolvedValue({ ...user, userId: 2 });
    await act(() => signIn());
    expect(queryClient.getQueryData(['events'])).toBeUndefined();
    expect(localStorage.getItem('chat')).toBeNull();
  });
});
