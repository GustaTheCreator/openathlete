// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { useMessagesWebSocket } from './use-messages-websocket.hooks';

type Handler = (data: unknown) => void;

// Like Socket.IO: `off` without a handler removes every listener of the event
const socket = vi.hoisted(() => {
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  return {
    listeners,
    connected: true,
    emit: () => undefined,
    on(event: string, handler: (data: unknown) => void) {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(handler));
    },
    off(event: string, handler?: (data: unknown) => void) {
      if (handler) listeners.get(event)?.delete(handler);
      else listeners.delete(event);
    },
  };
});

vi.mock('./messages.api', () => ({
  MessagesAPI: {
    getSocket: () => socket,
    connectSocket: () => Promise.resolve(),
    joinThread: () => undefined,
    leaveThread: () => undefined,
  },
}));
vi.mock('@/paraglide/messages', () => ({ m: {} }));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const count = () =>
  [...socket.listeners.values()].reduce((n, set) => n + set.size, 0);

function Listener({ onError }: { onError: (error: string) => void }) {
  useMessagesWebSocket({ onError });
  return null;
}

describe('useMessagesWebSocket', () => {
  it('removes only its own listeners when one screen closes', () => {
    const client = new QueryClient();
    const mount = (onError: (error: string) => void) => {
      const root = createRoot(document.createElement('div'));
      act(() =>
        root.render(
          <QueryClientProvider client={client}>
            <Listener onError={onError} />
          </QueryClientProvider>,
        ),
      );
      return () => act(() => root.unmount());
    };

    const stays = vi.fn();
    const closeStaying = mount(stays);
    const closeOther = mount(vi.fn());
    closeOther();

    socket.listeners
      .get('message_error')
      ?.forEach((handler: Handler) => handler({ error: 'x' }));
    expect(stays).toHaveBeenCalledWith('x');

    closeStaying();
    expect(count()).toBe(0);
  });
});
