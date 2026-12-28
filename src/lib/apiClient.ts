// Unified frontend API transport for YaadSe /api/* routes.
// Attaches the in-memory Bearer token and performs a single refresh-and-retry on 401.

import { attemptTokenRefresh, getAccessToken } from './authToken';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly payload: Record<string, unknown>;
  readonly aborted: boolean;
  readonly network: boolean;

  constructor(params: {
    message: string;
    status: number;
    code?: string;
    payload?: Record<string, unknown>;
    aborted?: boolean;
    network?: boolean;
  }) {
    super(params.message);
    this.name = 'ApiRequestError';
    this.status = params.status;
    this.code = params.code ?? 'api_error';
    this.payload = params.payload ?? {};
    this.aborted = Boolean(params.aborted);
    this.network = Boolean(params.network);
  }
}

function extractMessage(data: Record<string, unknown>, fallback: string): string {
  const candidates = [data.message, data.error, data.reason, data.skipped];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return fallback;
}

function buildAuthHeaders(existing?: HeadersInit): Headers {
  const headers = new Headers(existing);
  const token = getAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'YaadSe');
  }
  return headers;
}

async function performApiFetch<T>(
  url: string,
  init: RequestInit,
  networkErrorMessage: string,
  allowRetry = true
): Promise<T> {
  const isAuthEndpoint = url.startsWith('/api/auth/');
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      credentials: 'include',
      headers: buildAuthHeaders(init.headers),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiRequestError({
        message: 'Request cancelled.',
        status: 0,
        code: 'aborted',
        aborted: true,
      });
    }
    throw new ApiRequestError({
      message: networkErrorMessage,
      status: 0,
      code: 'network_error',
      network: true,
    });
  }

  if (res.status === 401 && allowRetry && !isAuthEndpoint) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      const retryHeaders = new Headers(init.headers);
      retryHeaders.set('Authorization', `Bearer ${refreshed}`);
      return performApiFetch<T>(url, { ...init, headers: retryHeaders }, networkErrorMessage, false);
    }
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code =
      typeof data.code === 'string' && /^[a-z0-9_]+$/i.test(data.code)
        ? data.code
        : typeof data.error === 'string' && /^[a-z0-9_]+$/i.test(data.error)
          ? data.error
          : `http_${res.status}`;
    throw new ApiRequestError({
      message: extractMessage(data, `Request failed (HTTP ${res.status}).`),
      status: res.status,
      code,
      payload: data,
    });
  }

  return data as T;
}

export async function apiRequestJson<T>(
  url: string,
  init: RequestInit = {},
  networkErrorMessage = 'Could not reach the YaadSe server.'
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return performApiFetch<T>(url, { ...init, headers }, networkErrorMessage);
}

export async function apiRequestForm<T>(
  url: string,
  formData: FormData,
  signal?: AbortSignal,
  networkErrorMessage = 'Could not reach the YaadSe server.'
): Promise<T> {
  return performApiFetch<T>(
    url,
    { method: 'POST', body: formData, signal },
    networkErrorMessage
  );
}
