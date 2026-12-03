import { configuredProviders } from './provider-config';

describe('configured providers', () => {
  const env = (values: Record<string, string>) => (key: string) => values[key];

  it('offers no connector on a bare instance', () => {
    expect(configuredProviders(env({}))).toEqual([]);
  });

  it('needs every setting of a connector', () => {
    expect(
      configuredProviders(
        env({
          STRAVA_CLIENT_ID: 'id',
          STRAVA_CLIENT_SECRET: 'secret',
          // Suunto also needs its subscription key
          SUUNTO_CLIENT_ID: 'id',
          SUUNTO_CLIENT_SECRET: 'secret',
          GARMIN_CLIENT_ID: 'id',
        }),
      ),
    ).toEqual(['STRAVA']);
  });

  it('offers COROS, which needs no credentials, once it can come back', () => {
    expect(
      configuredProviders(env({ APP_URL: 'https://app.example.org' })),
    ).toEqual(['COROS']);
  });

  it('offers Intervals.icu only when both client settings and the app URL are set', () => {
    const app = {
      APP_URL: 'https://app.example.org',
      INTERVALS_ICU_CLIENT_ID: 'id',
    };
    expect(configuredProviders(env(app))).toEqual(['COROS']);
    expect(
      configuredProviders(
        env({ ...app, INTERVALS_ICU_CLIENT_SECRET: 'secret' }),
      ),
    ).toEqual(['INTERVALS_ICU', 'COROS']);
  });

  it('offers Wahoo only with its public PKCE client configured', () => {
    expect(configuredProviders(env({ WAHOO_CLIENT_ID: 'id' }))).toEqual([
      'WAHOO',
    ]);
  });
});
