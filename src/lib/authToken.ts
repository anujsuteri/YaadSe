// In-memory access token store (never written to localStorage or sessionStorage).

let currentAccessToken: string | null = null;
let refreshHandler: (() => Promise<string | null>) | null = null;

export function getAccessToken(): string | null {
  return currentAccessToken;
}

export function setAccessToken(token: string | null): void {
  currentAccessToken = token && token.trim() ? token.trim() : null;
}

export function registerRefreshHandler(fn: (() => Promise<string | null>) | null): void {
  refreshHandler = fn;
}

export async function attemptTokenRefresh(): Promise<string | null> {
  if (!refreshHandler) return null;
  return refreshHandler();
}

export function getSafeRedirectPath(raw: unknown, fallback = '/dashboard'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (
    trimmed.startsWith('/login') ||
    trimmed.startsWith('/signup') ||
    trimmed.startsWith('/forgot-password') ||
    trimmed.startsWith('/reset-password')
  ) {
    return fallback;
  }
  return trimmed;
}
