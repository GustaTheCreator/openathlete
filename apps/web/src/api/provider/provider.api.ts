import client, { routes } from '@/utils/axios';

import {
  ActivityDescriptionPreviewQueryDto,
  ActivityDescriptionPreviewResponseDto,
  ConnectorProvider,
  CorosRegion,
  EmailLanguage,
  IntervalsOAuthTokenResponseDto,
  ProviderFullImportRequestDto,
  ProviderPreferencesDto,
  intervalsOAuthTokenResponseSchema,
} from '@openathlete/shared';

export interface ConnectedProvider {
  provider: ConnectorProvider;
  status: string;
  connectedAt: string;
  importActivitiesEnabled: boolean;
  exportWorkoutsEnabled: boolean;
  importMetricsEnabled: boolean;
  /** OpenAthlete's analysis written into new activities (Strava) */
  activityDescriptionEnabled: boolean;
  /** null: the user's language */
  activityDescriptionLanguage: EmailLanguage | null;
  /** The connection allows editing activities; otherwise connect again */
  activityDescriptionAuthorized: boolean;
  /** Intervals.icu accepted the calendar write permission */
  exportWorkoutsAuthorized: boolean;
  fullImportRequestedAt: string | null;
  fullImportCompletedAt: string | null;
}

export interface GetOAuthUriResponse {
  uri: string;
  codeVerifier?: string; // For PKCE providers: Garmin, COROS, Wahoo, Intervals.icu
  state?: string;
}

export interface ImportAllActivitiesResponse {
  success: boolean;
  message?: string;
  // The import runs in the background; follow it through fullImportCompletedAt
  queued?: boolean;
}

export class ProviderAPI {
  static async getOAuthUri({
    provider,
    region,
    intent,
  }: {
    provider: ConnectorProvider;
    region?: CorosRegion;
    intent?: 'workout_export';
  }): Promise<GetOAuthUriResponse> {
    const res = await client.get(routes.provider.getOAuthUri(provider), {
      params: { region, intent },
    });
    return res.data;
  }

  static async setOAuthToken({
    provider,
    code,
    codeVerifier,
    scope,
    state,
  }: {
    provider: ConnectorProvider;
    code: string;
    codeVerifier?: string;
    /** Scopes the user accepted, from the redirect (Strava) */
    scope?: string;
    state?: string;
  }): Promise<IntervalsOAuthTokenResponseDto | void> {
    const res = await client.post<unknown>(
      routes.provider.setOAuthToken(provider),
      {
        code,
        ...(codeVerifier && { codeVerifier }),
        ...(scope && { scope }),
        ...(state && { state }),
      },
    );
    if (provider !== 'INTERVALS_ICU') return;
    return intervalsOAuthTokenResponseSchema.parse(res.data);
  }

  static async disconnect(
    provider: ConnectorProvider,
  ): Promise<{ success: boolean; message: string; remoteRevoked?: boolean }> {
    const res = await client.post(routes.provider.disconnect(provider));
    return res.data;
  }

  static async getConnectedProviders(): Promise<ConnectedProvider[]> {
    const res = await client.get(routes.provider.getConnected);
    return res.data;
  }

  static async updatePreferences(
    provider: ConnectorProvider,
    payload: ProviderPreferencesDto,
  ): Promise<{ success: boolean }> {
    const res = await client.patch(
      routes.provider.updatePreferences(provider),
      payload,
    );
    return res.data;
  }

  static async getActivityDescriptionPreview(
    params: ActivityDescriptionPreviewQueryDto,
  ): Promise<ActivityDescriptionPreviewResponseDto> {
    const res = await client.get(routes.provider.activityDescriptionPreview, {
      params,
    });
    return res.data;
  }

  static async importAllActivities(
    provider: ConnectorProvider,
    request: ProviderFullImportRequestDto,
  ): Promise<ImportAllActivitiesResponse> {
    const res = await client.post(
      routes.provider.importAllActivities(provider),
      request,
    );
    return res.data;
  }
}
