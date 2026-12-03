import { expect } from '@playwright/test';

import { test } from '../../support/authenticated-test';
import { trackPageProblems } from '../../support/page-health';

const account = {
  provider: 'INTERVALS_ICU',
  status: 'active',
  connectedAt: new Date().toISOString(),
  importActivitiesEnabled: true,
  exportWorkoutsEnabled: false,
  importMetricsEnabled: false,
  activityDescriptionEnabled: false,
  activityDescriptionLanguage: null,
  activityDescriptionAuthorized: false,
  exportWorkoutsAuthorized: false,
  fullImportRequestedAt: null,
  fullImportCompletedAt: null,
};

test('connects Intervals.icu with state-bound PKCE and explicit workout export consent', async ({
  page,
}) => {
  const problems = trackPageProblems(page);
  let connected = false;
  let exportAuthorized = false;
  let exportEnabled = false;
  let tokenBody: Record<string, unknown> | undefined;
  const authorizationIntents: string[] = [];

  await page.route('**/api/instance', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), providers: ['INTERVALS_ICU'] },
    });
  });
  await page.route('**/provider/connected', async (route) => {
    await route.fulfill({
      json: connected
        ? [
            {
              ...account,
              exportWorkoutsEnabled: exportEnabled,
              exportWorkoutsAuthorized: exportAuthorized,
            },
          ]
        : [],
    });
  });
  await page.route(
    (url) => url.pathname.endsWith('/provider/intervals_icu/uri'),
    async (route) => {
      const intent = new URL(route.request().url()).searchParams.get('intent');
      authorizationIntents.push(intent ?? 'connect');
      const callback = new URL('/auth/callback/intervals_icu', page.url());
      callback.searchParams.set('code', 'mock-code');
      const state = intent === 'workout_export' ? 'export-state' : 'mock-state';
      callback.searchParams.set('state', state);
      await route.fulfill({
        json: {
          uri: callback.toString(),
          codeVerifier: 'mock-code-verifier',
          state,
        },
      });
    },
  );
  await page.route('**/provider/intervals_icu/token', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    tokenBody = body;
    connected = true;
    if (body.state === 'export-state') {
      exportAuthorized = true;
      exportEnabled = true;
    }
    await route.fulfill({
      status: 201,
      json: {
        providerAccountId: 42,
        provider: account.provider,
        status: account.status,
        athleteId: 7,
        ...(body.state === 'export-state' && {
          exportWorkoutsAuthorized: true,
        }),
      },
    });
  });

  await page.goto('/dashboard/settings?tab=connectors');
  await page
    .getByRole('button', { name: 'Connect', exact: true })
    .last()
    .click();
  await page.getByRole('button', { name: 'Magene', exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect.poll(() => tokenBody?.state).toBe('mock-state');

  await page.goto('/dashboard/settings?tab=connectors');
  await page
    .getByRole('button', { name: 'Intervals.icu Sync options' })
    .click();
  await expect(
    page.locator('#INTERVALS_ICU-importActivitiesEnabled'),
  ).toBeVisible();
  const exportSwitch = page.locator('#INTERVALS_ICU-exportWorkoutsEnabled');
  await expect(exportSwitch).toBeVisible();
  await expect(exportSwitch).not.toBeChecked();
  await expect(page.locator('#INTERVALS_ICU-importMetricsEnabled')).toHaveCount(
    0,
  );
  await expect(page.getByText(/Use one route per device/)).toBeVisible();

  await exportSwitch.click();
  await expect.poll(() => tokenBody?.state).toBe('export-state');
  expect(authorizationIntents).toEqual(['connect', 'workout_export']);
  await page.goto('/dashboard/settings?tab=connectors');
  await page
    .getByRole('button', { name: 'Intervals.icu Sync options' })
    .click();
  await expect(
    page.locator('#INTERVALS_ICU-exportWorkoutsEnabled'),
  ).toBeChecked();
  expect(problems).toEqual([]);
});
