/** Owned concern: resolve explicit API bearer-token posture for frontend clients. */

type EnvSource = Record<string, unknown>;
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const TOKEN_EXPIRATION_REFRESH_SKEW_SECONDS = 30;

type CachedApiBearerToken = Readonly<{
  configuredToken: string | undefined;
  refreshUrl: string;
  token: string;
}>;

let cachedApiBearerToken: CachedApiBearerToken | undefined;

function readNonBlankEnv(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalizedValue = value.trim();
  return normalizedValue.length > 0 ? normalizedValue : undefined;
}

function decodeJwtPayload(token: string): Record<string, unknown> | undefined {
  const [, payloadSegment] = token.split('.');
  if (!payloadSegment) {
    return undefined;
  }

  try {
    const normalizedSegment = payloadSegment.replaceAll('-', '+').replaceAll('_', '/');
    const paddedSegment = normalizedSegment.padEnd(
      Math.ceil(normalizedSegment.length / 4) * 4,
      '='
    );
    const payload = JSON.parse(atob(paddedSegment)) as unknown;

    return payload != null && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function isRecordPayload(payload: unknown): payload is Record<string, unknown> {
  if (payload == null) {
    return false;
  }

  if (typeof payload !== 'object') {
    return false;
  }

  return !Array.isArray(payload);
}

function resolveJwtExpirationSeconds(token: string): number | undefined {
  const expiration = decodeJwtPayload(token)?.exp;

  return typeof expiration === 'number' ? expiration : undefined;
}

function isExpiredOrExpiring(token: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  const expirationSeconds = resolveJwtExpirationSeconds(token);

  return (
    expirationSeconds !== undefined &&
    expirationSeconds <= nowSeconds + TOKEN_EXPIRATION_REFRESH_SKEW_SECONDS
  );
}

function readBearerTokenRefreshPayload(payload: unknown): string | undefined {
  if (!isRecordPayload(payload)) {
    return undefined;
  }

  return readNonBlankEnv(payload.bearerToken);
}

function matchesCachedApiBearerToken(
  configuredToken: string | undefined,
  refreshUrl: string | undefined
): CachedApiBearerToken | undefined {
  const cachedToken = cachedApiBearerToken;

  if (cachedToken === undefined) {
    return undefined;
  }

  if (refreshUrl === undefined) {
    return undefined;
  }

  if (cachedToken.configuredToken !== configuredToken) {
    return undefined;
  }

  return cachedToken.refreshUrl === refreshUrl ? cachedToken : undefined;
}

function readCachedApiBearerToken(
  configuredToken: string | undefined,
  refreshUrl: string | undefined
): string | undefined {
  const cachedToken = matchesCachedApiBearerToken(configuredToken, refreshUrl);

  if (cachedToken === undefined) {
    return undefined;
  }

  if (isExpiredOrExpiring(cachedToken.token)) {
    cachedApiBearerToken = undefined;
    return undefined;
  }

  return cachedToken.token;
}

function shouldRefreshApiBearerToken(
  configuredToken: string | undefined,
  forceRefresh: boolean | undefined
): boolean {
  if (forceRefresh) {
    return true;
  }

  if (configuredToken === undefined) {
    return true;
  }

  return isExpiredOrExpiring(configuredToken);
}

function canUseApiBearerTokenRefreshEndpoint(refreshUrl: string | undefined): refreshUrl is string {
  return refreshUrl !== undefined && typeof globalThis.fetch === 'function';
}

function cacheApiBearerToken(
  configuredToken: string | undefined,
  refreshUrl: string,
  token: string
): void {
  cachedApiBearerToken = {
    configuredToken,
    refreshUrl,
    token,
  };
}

export function resolveApiBearerToken(env: EnvSource = import.meta.env): string | undefined {
  return readNonBlankEnv(env.VITE_API_BEARER_TOKEN);
}

export function resolveApiBearerTokenRefreshUrl(
  env: EnvSource = import.meta.env
): string | undefined {
  return readNonBlankEnv(env.VITE_API_BEARER_TOKEN_REFRESH_URL);
}

export function canRefreshApiBearerToken(env: EnvSource = import.meta.env): boolean {
  return resolveApiBearerTokenRefreshUrl(env) !== undefined;
}

export function canRecoverLocalApiBearerSession(env: EnvSource = import.meta.env): boolean {
  return canRefreshApiBearerToken(env);
}

function usableToken(token: string | undefined): string | undefined {
  return token !== undefined && !isExpiredOrExpiring(token) ? token : undefined;
}

async function refreshApiBearerToken(
  refreshUrl: string,
  fetcher: FetchLike = globalThis.fetch.bind(globalThis),
  signal?: AbortSignal | null
): Promise<string | undefined> {
  const response = await fetcher(refreshUrl, {
    ...(signal ? { signal } : {}),
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    return undefined;
  }

  try {
    return usableToken(readBearerTokenRefreshPayload(await response.json()));
  } catch {
    return undefined;
  }
}

type BearerRequestOptions = Readonly<{
  fetcher?: FetchLike;
  forceRefresh?: boolean;
  signal?: AbortSignal | null;
  assertCurrent?: () => void;
}>;

function requireActiveRequest({ signal, assertCurrent }: BearerRequestOptions): void {
  signal?.throwIfAborted();
  assertCurrent?.();
}

export async function resolveApiBearerTokenForRequest(
  env: EnvSource = import.meta.env,
  options: BearerRequestOptions = {}
): Promise<string | undefined> {
  requireActiveRequest(options);
  const configuredToken = resolveApiBearerToken(env);
  const refreshUrl = resolveApiBearerTokenRefreshUrl(env);
  const cachedToken = readCachedApiBearerToken(configuredToken, refreshUrl);

  if (!options.forceRefresh && cachedToken !== undefined) {
    return cachedToken;
  }

  const shouldRefresh = shouldRefreshApiBearerToken(configuredToken, options.forceRefresh);

  if (shouldRefresh && canUseApiBearerTokenRefreshEndpoint(refreshUrl)) {
    const refreshedToken = await refreshApiBearerToken(refreshUrl, options.fetcher, options.signal);
    requireActiveRequest(options);

    if (refreshedToken !== undefined) {
      cacheApiBearerToken(configuredToken, refreshUrl, refreshedToken);
      return refreshedToken;
    }
  }

  return usableToken(configuredToken);
}

export async function recoverLocalApiBearerSession(
  env: EnvSource = import.meta.env,
  options: { fetcher?: FetchLike } = {}
): Promise<boolean> {
  let bearerToken: string | undefined;

  try {
    bearerToken = await resolveApiBearerTokenForRequest(env, {
      fetcher: options.fetcher,
      forceRefresh: true,
    });
  } catch {
    return false;
  }

  return bearerToken !== undefined;
}
