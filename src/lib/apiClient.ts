// Unified frontend API transport for YaadSe local Express /api/* routes.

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

async function performApiFetch<T>(
  url: string,
  init: RequestInit,
  networkErrorMessage: string
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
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

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code =
      typeof data.error === 'string' && /^[a-z0-9_]+$/i.test(data.error)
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
  networkErrorMessage = 'Could not reach the local YaadSe server.'
): Promise<T> {
  const headers: HeadersInit = {
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers ?? {}),
  };
  return performApiFetch<T>(url, { ...init, headers }, networkErrorMessage);
}

export async function apiRequestForm<T>(
  url: string,
  formData: FormData,
  signal?: AbortSignal,
  networkErrorMessage = 'Could not reach the local YaadSe server.'
): Promise<T> {
  return performApiFetch<T>(
    url,
    { method: 'POST', body: formData, signal },
    networkErrorMessage
  );
}
