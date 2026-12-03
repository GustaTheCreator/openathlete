import axios, { isAxiosError } from 'axios';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ConnectorProvider, ProviderAccount } from '@openathlete/database';
import { ApiEnvSchemaType } from '@openathlete/shared';

import { PrismaService } from 'src/modules/prisma/services/prisma.service';

import { BaseProviderService, OAuthConfig } from '../base';
import { providerRedirectUri } from '../base/provider-urls';

const AUTH_BASE = 'https://intervals.icu/oauth';
const API_BASE = 'https://intervals.icu/api/v1';
const REQUIRED_SCOPE = 'ACTIVITY:READ';
const WORKOUT_EXPORT_SCOPE = 'CALENDAR:WRITE';

type IntervalsTokenResponse = {
  access_token?: unknown;
  token_type?: unknown;
  scope?: unknown;
  athlete?: { id?: unknown };
};

@Injectable()
export class IntervalsOAuthService extends BaseProviderService {
  protected readonly provider = ConnectorProvider.INTERVALS_ICU;
  private readonly serviceLogger = new Logger(IntervalsOAuthService.name);
  private readonly encryptionKey: Buffer;

  protected get oauthConfig(): OAuthConfig {
    return {
      authorizationUrl: `${AUTH_BASE}/authorize`,
      tokenUrl: 'https://intervals.icu/api/oauth/token',
      clientId: this.configService.get('INTERVALS_ICU_CLIENT_ID') || '',
      clientSecret: this.configService.get('INTERVALS_ICU_CLIENT_SECRET') || '',
      redirectUri: providerRedirectUri(
        undefined,
        this.configService.get('APP_URL'),
        'intervals_icu',
      ),
      scopes: [REQUIRED_SCOPE],
    };
  }

  constructor(
    prisma: PrismaService,
    configService: ConfigService<ApiEnvSchemaType, true>,
  ) {
    super(prisma, configService);
    this.encryptionKey = Buffer.from(
      hkdfSync(
        'sha256',
        configService.get('HASH_PEPPER'),
        Buffer.alloc(0),
        'openathlete/intervals-icu',
        32,
      ),
    );
  }

  /** One consent screen asks for rides and calendar together. */
  getAuthorizationUriWithPKCE(): {
    uri: string;
    codeVerifier: string;
    state: string;
  } {
    const codeVerifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');
    const state = randomBytes(32).toString('base64url');
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.oauthConfig.clientId,
      redirect_uri: this.oauthConfig.redirectUri,
      scope: [REQUIRED_SCOPE, WORKOUT_EXPORT_SCOPE].join(','),
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
    });
    return {
      uri: `${this.oauthConfig.authorizationUrl}?${params.toString()}`,
      codeVerifier,
      state,
    };
  }

  async connect(
    code: string,
    codeVerifier: string,
    athleteId: number,
  ): Promise<ProviderAccount> {
    const config = this.oauthConfig;
    let token: IntervalsTokenResponse;
    try {
      const response = await axios.post<IntervalsTokenResponse>(
        config.tokenUrl,
        new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.redirectUri,
          code_verifier: codeVerifier,
        }).toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          maxRedirects: 0,
          timeout: 30_000,
        },
      );
      token = response.data;
    } catch {
      throw new Error('Intervals.icu OAuth token exchange failed');
    }
    const scopes = token?.scope;
    if (
      typeof token?.access_token !== 'string' ||
      !token.access_token.trim() ||
      typeof scopes !== 'string'
    ) {
      throw new Error('Intervals.icu returned an incomplete token response');
    }
    const grantedScopes = new Set(scopes.split(/[\s,]+/).filter(Boolean));
    if (!grantedScopes.has(REQUIRED_SCOPE)) {
      throw new Error('Intervals.icu did not grant ACTIVITY:READ permission');
    }
    // The athlete can untick the calendar permission on the consent screen
    const exportWorkoutsEnabled = grantedScopes.has(WORKOUT_EXPORT_SCOPE);

    const externalUserId = token.athlete?.id;
    if (
      (typeof externalUserId !== 'string' &&
        typeof externalUserId !== 'number') ||
      String(externalUserId).length === 0
    ) {
      throw new Error('Intervals.icu athlete response did not contain an id');
    }

    const encryptedToken = this.encrypt(athleteId, token.access_token);
    return this.prisma.$transaction(async (tx) => {
      // ProviderAccount has no athlete/provider unique constraint. Serialize
      // reconnects so simultaneous callbacks cannot create duplicate rows.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(41826, ${athleteId}::int)`;
      const existing = await tx.providerAccount.findFirst({
        where: { athleteId, provider: this.provider },
      });
      if (existing) {
        if (
          existing.externalUserId !== String(externalUserId) &&
          !existing.disconnectedByUser
        ) {
          throw new ConflictException({
            code: 'INTERVALS_ICU_ACCOUNT_CHANGED',
            message:
              'Disconnect the current Intervals.icu account before connecting a different one',
          });
        }
        await tx.lifecycleEmail.deleteMany({
          where: {
            kind: 'CONNECTION_LOST',
            ref: String(existing.providerAccountId),
          },
        });
        return tx.providerAccount.update({
          where: { providerAccountId: existing.providerAccountId },
          data: {
            accessToken: encryptedToken,
            refreshToken: '',
            expiresAt: null,
            scopes,
            externalUserId: String(externalUserId),
            status: 'active',
            disconnectedByUser: false,
            exportWorkoutsEnabled,
          },
        });
      }
      return tx.providerAccount.create({
        data: {
          athleteId,
          provider: this.provider,
          accessToken: encryptedToken,
          refreshToken: '',
          expiresAt: null,
          scopes,
          externalUserId: String(externalUserId),
          status: 'active',
          exportWorkoutsEnabled,
        },
      });
    });
  }

  /** Returns the plaintext token only to trusted provider import code. */
  accessToken(account: ProviderAccount): string {
    if (account.provider !== ConnectorProvider.INTERVALS_ICU) {
      throw new Error('Provider account is not an Intervals.icu account');
    }
    return this.decrypt(account.athleteId, account.accessToken);
  }

  async disconnect(account: ProviderAccount): Promise<boolean> {
    let remoteRevoked = false;
    try {
      await axios.delete(`${API_BASE}/disconnect-app`, {
        headers: { Authorization: `Bearer ${this.accessToken(account)}` },
        maxRedirects: 0,
        timeout: 30_000,
      });
      remoteRevoked = true;
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      this.serviceLogger.warn(
        `Intervals.icu remote disconnect failed for account ${account.providerAccountId} (${status ?? 'network'}); local access was revoked`,
      );
    } finally {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(41826, ${account.athleteId}::int)`;
        const result = await tx.providerAccount.updateMany({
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
        if (result.count === 1) {
          await tx.providerWorkoutExport.deleteMany({
            where: {
              athleteId: account.athleteId,
              provider: ConnectorProvider.INTERVALS_ICU,
            },
          });
        }
      });
    }
    return remoteRevoked;
  }

  private encrypt(athleteId: number, value: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    cipher.setAAD(Buffer.from(String(athleteId)));
    const encrypted = Buffer.concat([
      cipher.update(value, 'utf8'),
      cipher.final(),
    ]);
    return [
      'v1',
      iv.toString('base64'),
      cipher.getAuthTag().toString('base64'),
      encrypted.toString('base64'),
    ].join(':');
  }

  private decrypt(athleteId: number, value: string): string {
    const [version, iv, tag, encrypted] = value.split(':');
    if (version !== 'v1' || !iv || !tag || !encrypted) {
      throw new Error('Invalid encrypted Intervals.icu credential');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(iv, 'base64'),
    );
    decipher.setAAD(Buffer.from(String(athleteId)));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(encrypted, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }
}
