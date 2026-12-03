import type { Config, DiskProvider } from '../config.ts';
import { ApiError } from '../http.ts';

export type OAuthTokens = {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number | null;
};

export type DiskAccount = { account: string | null; refreshToken: string | null };

export function redirectUri(cfg: Config, provider: DiskProvider): string {
  return `${cfg.apiOrigin}${cfg.diskProviders[provider].redirectPath}`;
}

export function authorizeUrl(cfg: Config, provider: DiskProvider, state: string): string {
  const conf = cfg.diskProviders[provider];
  const url = new URL(conf.authorizeUrl);
  url.searchParams.set('client_id', conf.clientId);
  url.searchParams.set('redirect_uri', redirectUri(cfg, provider));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', conf.scope);
  url.searchParams.set('state', state);
  for (const [key, value] of Object.entries(conf.extraParams ?? {})) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

/** Обмен кода на токены. Провайдеры отличаются только адресом и полями ответа. */
export async function exchangeCode(
  cfg: Config,
  provider: DiskProvider,
  code: string,
): Promise<OAuthTokens> {
  const conf = cfg.diskProviders[provider];
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: conf.clientId,
    client_secret: conf.clientSecret,
    redirect_uri: redirectUri(cfg, provider),
  });
  const response = await fetch(conf.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response || !response.ok) throw new ApiError(502, 'disk_token_failed', 'Диск не отдал токен');
  const payload = (await response.json().catch(() => null)) as
    | { access_token?: string; refresh_token?: string; expires_in?: number }
    | null;
  if (!payload?.access_token) throw new ApiError(502, 'disk_token_failed', 'Диск не отдал токен');
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? null,
    expiresIn: payload.expires_in ?? null,
  };
}

/** Обновление доступа: refresh token лежит в базе запечатанным, наружу не уходит. */
export async function refreshAccessToken(
  cfg: Config,
  provider: DiskProvider,
  refreshToken: string,
): Promise<OAuthTokens> {
  const conf = cfg.diskProviders[provider];
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: conf.clientId,
  });
  if (conf.clientSecret) body.set('client_secret', conf.clientSecret);
  const response = await fetch(conf.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response) throw new ApiError(502, 'disk_unreachable', 'Диск не отвечает: доступ не обновить');
  const payload = (await response.json().catch(() => null)) as
    | { access_token?: string; refresh_token?: string; expires_in?: number; error?: string }
    | null;
  if (response.ok) {
    if (!payload?.access_token) throw new ApiError(502, 'disk_token_failed', 'Диск не отдал доступ');
    return {
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token ?? null,
      expiresIn: payload.expires_in ?? null,
    };
  }
  // Отозванный доступ провайдер называет invalid_grant; остальное — наша настройка.
  if (payload?.error === 'invalid_grant' || response.status === 401 && payload?.error === 'invalid_token') {
    throw new ApiError(409, 'disk_access_revoked', 'Диск больше не пускает: доступ отозван');
  }
  throw new ApiError(502, 'disk_token_failed', 'Диск не отдал доступ: проверьте настройки приложения');
}

/** Аккаунт для карточки: почта или логин, если провайдер их отдаёт. */
export async function fetchAccount(
  cfg: Config,
  provider: DiskProvider,
  accessToken: string,
): Promise<string | null> {
  const conf = cfg.diskProviders[provider];
  // Яндекс ждёт OAuth, остальные — Bearer; иначе карточка диска останется без имени.
  const authorization = provider === 'yandex' ? `OAuth ${accessToken}` : `Bearer ${accessToken}`;
  const response = await fetch(conf.userInfoUrl, {
    headers: { authorization, accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!response || !response.ok) return null;
  const payload = (await response.json().catch(() => null)) as
    | { email?: string; default_email?: string; login?: string }
    | null;
  return payload?.email ?? payload?.default_email ?? payload?.login ?? null;
}
