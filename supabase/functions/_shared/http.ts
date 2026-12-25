// Shared CORS, response, and auth helpers for YaadSe Supabase Edge Functions.

const ALLOWED_ORIGINS_DEFAULT = [
  'https://yaadse.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

export function parseAllowedOrigins(): Set<string> {
  const raw = Deno.env.get('ALLOWED_ORIGINS')?.trim();
  const list = raw
    ? raw
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    : ALLOWED_ORIGINS_DEFAULT;
  return new Set(list);
}

export function buildCorsHeaders(origin: string | null, allowed: Set<string>): HeadersInit {
  const normalized = origin ? origin.trim().replace(/\/+$/, '') : '';
  const allowOrigin = normalized && allowed.has(normalized) ? origin! : '';
  return {
    ...(allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin } : {}),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: HeadersInit = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function normalizeE164India(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  let national = '';
  if (digits.length === 12 && digits.startsWith('91')) {
    national = digits.slice(2);
  } else if (digits.length === 10) {
    national = digits;
  } else {
    return null;
  }
  if (!/^[6-9]\d{9}$/.test(national)) return null;
  return `+91${national}`;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function getSupabaseAdminConfig(): { url: string; serviceKey: string } | null {
  const url = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

export async function adminRest(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const cfg = getSupabaseAdminConfig();
  if (!cfg) {
    throw new Error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.');
  }
  return await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${cfg.serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

/**
 * Verifies the caller's Supabase JWT via GET /auth/v1/user.
 * Returns the authenticated user id and email, or null if missing/invalid.
 */
export async function getAuthenticatedUser(
  req: Request
): Promise<{ id: string; email: string | null } | null> {
  const authHeader = req.headers.get('authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) return null;

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '');
  const apikey =
    Deno.env.get('SUPABASE_ANON_KEY')?.trim() ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (!supabaseUrl || !apikey) return null;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: unknown; email?: unknown };
    if (typeof user.id !== 'string' || !user.id) return null;
    return {
      id: user.id,
      email: typeof user.email === 'string' ? user.email : null,
    };
  } catch {
    return null;
  }
}

export function isValidCronOrServiceCall(req: Request): boolean {
  const cronSecret = Deno.env.get('CRON_SECRET')?.trim();
  const provided = req.headers.get('x-cron-secret')?.trim();
  if (cronSecret && provided) {
    const enc = new TextEncoder();
    return constantTimeEqual(enc.encode(cronSecret), enc.encode(provided));
  }
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  const authHeader = req.headers.get('authorization') ?? '';
  const bearer = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (serviceKey && bearer) {
    const enc = new TextEncoder();
    return constantTimeEqual(enc.encode(serviceKey), enc.encode(bearer));
  }
  return false;
}

export function getIstDateAndTime(now: Date = new Date()): {
  doseDate: string;
  timeHHMM: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    doseDate: `${get('year')}-${get('month')}-${get('day')}`,
    timeHHMM: `${hour}:${get('minute')}`,
  };
}
