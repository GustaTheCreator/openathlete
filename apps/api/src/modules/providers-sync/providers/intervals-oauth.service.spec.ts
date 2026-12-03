import axios from 'axios';

import { ConnectorProvider } from '@openathlete/database';

import { IntervalsOAuthService } from './intervals-oauth.service';

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn(), delete: jest.fn() },
  isAxiosError: jest.fn(() => false),
}));

describe('IntervalsOAuthService', () => {
  function setup() {
    const savedAccount = {
      providerAccountId: 21,
      athleteId: 41,
      provider: ConnectorProvider.INTERVALS_ICU,
      accessToken: '',
      status: 'active',
    };
    const tx = {
      $executeRaw: jest.fn(),
      providerAccount: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn(async ({ data }) => ({ ...savedAccount, ...data })),
        update: jest.fn(async ({ data }) => ({ ...savedAccount, ...data })),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      providerWorkoutExport: { deleteMany: jest.fn() },
      lifecycleEmail: { deleteMany: jest.fn() },
    };
    const prisma = {
      ...tx,
      providerAccount: { ...tx.providerAccount, updateMany: jest.fn() },
      $transaction: jest.fn(async (operation: (client: typeof tx) => unknown) =>
        operation(tx),
      ),
    };
    const config = {
      get: (key: string) => {
        const values: Record<string, string> = {
          INTERVALS_ICU_CLIENT_ID: 'client-id',
          INTERVALS_ICU_CLIENT_SECRET: 'client-secret',
          APP_URL: 'https://openathlete.test/',
          HASH_PEPPER: 'test-pepper-that-is-not-a-secret',
        };
        return values[key];
      },
    };
    return {
      service: new IntervalsOAuthService(prisma as never, config as never),
      prisma,
      tx,
    };
  }

  beforeEach(() => jest.clearAllMocks());

  it('builds a stateful S256 authorization URL asking for both permissions', () => {
    const { service } = setup();
    const login = service.getAuthorizationUriWithPKCE();
    const url = new URL(login.uri);
    expect(url.origin + url.pathname).toBe(
      'https://intervals.icu/oauth/authorize',
    );
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://openathlete.test/auth/callback/intervals_icu',
    );
    expect(url.searchParams.get('scope')).toBe('ACTIVITY:READ,CALENDAR:WRITE');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe(login.state);
    expect(login.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('stores encrypted credentials and leaves export off without calendar write', async () => {
    const { service, tx } = setup();
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'ACTIVITY:READ',
        athlete: { id: 'i123' },
      },
    });

    const account = await service.connect('oauth-code', 'verifier', 41);

    expect(axios.post).toHaveBeenCalledWith(
      'https://intervals.icu/api/oauth/token',
      expect.stringContaining('client_secret=client-secret'),
      expect.objectContaining({ maxRedirects: 0 }),
    );
    expect(account.accessToken).not.toBe('plain-token');
    expect(service.accessToken(account as never)).toBe('plain-token');
    expect(tx.providerAccount.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        athleteId: 41,
        provider: ConnectorProvider.INTERVALS_ICU,
        externalUserId: 'i123',
        scopes: 'ACTIVITY:READ',
        refreshToken: '',
      }),
    });
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(
      tx.providerAccount.create.mock.calls[0][0].data.exportWorkoutsEnabled,
    ).toBe(false);
  });

  it('preserves the import preference while reauthorizing the same account', async () => {
    const { service, tx } = setup();
    tx.providerAccount.findFirst.mockResolvedValue({
      providerAccountId: 21,
      externalUserId: 'i123',
      importActivitiesEnabled: false,
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'ACTIVITY:READ',
        athlete: { id: 'i123' },
      },
    });
    await service.connect('oauth-code', 'verifier', 41);
    const updateData = tx.providerAccount.update.mock.calls[0][0].data;
    expect(updateData).not.toHaveProperty('importActivitiesEnabled');
    expect(updateData.exportWorkoutsEnabled).toBe(false);
  });

  it('rejects a token response that omits Activity Read scope', async () => {
    const { service, prisma } = setup();
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'PROFILE:READ',
        athlete: { id: 'i123' },
      },
    });
    await expect(service.connect('oauth-code', 'verifier', 41)).rejects.toThrow(
      'did not grant ACTIVITY:READ',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses to switch the active Intervals.icu identity without disconnecting first', async () => {
    const { service, tx } = setup();
    tx.providerAccount.findFirst.mockResolvedValue({
      providerAccountId: 21,
      externalUserId: 'old-account',
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'ACTIVITY:READ,CALENDAR:WRITE',
        athlete: { id: 'new-account' },
      },
    });
    await expect(
      service.connect('oauth-code', 'verifier', 41),
    ).rejects.toMatchObject({
      response: {
        code: 'INTERVALS_ICU_ACCOUNT_CHANGED',
      },
    });
    expect(tx.providerAccount.update).not.toHaveBeenCalled();
  });

  it('allows a new Intervals.icu identity after an explicit disconnect', async () => {
    const { service, tx } = setup();
    tx.providerAccount.findFirst.mockResolvedValue({
      providerAccountId: 21,
      externalUserId: 'old-account',
      disconnectedByUser: true,
      status: 'revoked',
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'ACTIVITY:READ,CALENDAR:WRITE',
        athlete: { id: 'new-account' },
      },
    });
    const account = await service.connect('oauth-code', 'verifier', 41);
    expect(account.externalUserId).toBe('new-account');
    expect(tx.providerAccount.update).toHaveBeenCalledWith({
      where: { providerAccountId: 21 },
      data: expect.objectContaining({
        externalUserId: 'new-account',
        disconnectedByUser: false,
      }),
    });
  });

  it('clears Intervals.icu receipts atomically with an explicit disconnect', async () => {
    const { service, tx } = setup();
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'ACTIVITY:READ',
        athlete: { id: 'i123' },
      },
    });
    const account = await service.connect('oauth-code', 'verifier', 41);
    await service.disconnect(account);
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.providerAccount.updateMany).toHaveBeenCalledWith({
      where: {
        providerAccountId: account.providerAccountId,
        status: 'active',
        accessToken: account.accessToken,
      },
      data: {
        status: 'revoked',
        disconnectedByUser: true,
        accessToken: '',
      },
    });
    expect(tx.providerWorkoutExport.deleteMany).toHaveBeenCalledWith({
      where: { athleteId: 41, provider: ConnectorProvider.INTERVALS_ICU },
    });
  });

  it('enables workout export when calendar write is granted', async () => {
    const { service, tx } = setup();
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'ACTIVITY:READ,CALENDAR:WRITE',
        athlete: { id: 'i123' },
      },
    });
    await service.connect('oauth-code', 'verifier', 41);
    expect(tx.providerAccount.create.mock.calls[0][0].data).toMatchObject({
      exportWorkoutsEnabled: true,
      scopes: 'ACTIVITY:READ,CALENDAR:WRITE',
    });
  });

  it('keeps imports connected when calendar write is unticked', async () => {
    const { service, prisma, tx } = setup();
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        access_token: 'plain-token',
        scope: 'ACTIVITY:READ',
        athlete: { id: 'i123' },
      },
    });
    const account = await service.connect('oauth-code', 'verifier', 41);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(tx.providerAccount.create.mock.calls[0][0].data).toMatchObject({
      exportWorkoutsEnabled: false,
      scopes: 'ACTIVITY:READ',
    });
    expect(tx.providerAccount.create.mock.calls[0][0].data).not.toHaveProperty(
      'importActivitiesEnabled',
    );
    expect(account.exportWorkoutsEnabled).toBe(false);
  });
});
