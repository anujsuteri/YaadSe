// Server-only Supabase client factory & sanitized error helpers.
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY strictly from server env (never VITE_*).

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Response } from 'express';

function cleanEnv(name: string): string {
  const raw = process.env[name]?.trim() || '';
  return raw.replace(/^['"]|['"]$/g, '').trim();
}

export class DatabaseNotConfiguredError extends Error {
  readonly status = 503;
  readonly code = 'database_not_configured';

  constructor(
    message = 'Online database is not configured yet. Add the required database credentials in server Secrets.'
  ) {
    super(message);
    this.name = 'DatabaseNotConfiguredError';
  }
}

export class DatabaseOperationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 500, code = 'database_error') {
    super(message);
    this.name = 'DatabaseOperationError';
    this.status = status;
    this.code = code;
  }
}

export function getSupabaseConfig(): {
  url: string;
  serviceRoleKey: string;
  configured: boolean;
  missing: string[];
  invalid: string[];
} {
  const url = cleanEnv('SUPABASE_URL');
  const serviceRoleKey = cleanEnv('SUPABASE_SERVICE_ROLE_KEY');
  const missing: string[] = [];
  const invalid: string[] = [];

  if (!url) {
    missing.push('SUPABASE_URL');
  } else {
    try {
      const parsed = new URL(url);
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
        invalid.push('SUPABASE_URL must use HTTPS');
      }
    } catch {
      invalid.push('SUPABASE_URL must be a valid URL');
    }
  }

  if (!serviceRoleKey) {
    missing.push('SUPABASE_SERVICE_ROLE_KEY');
  } else if (serviceRoleKey.length < 20) {
    invalid.push('SUPABASE_SERVICE_ROLE_KEY looks incomplete');
  }

  return {
    url,
    serviceRoleKey,
    configured: missing.length === 0 && invalid.length === 0,
    missing,
    invalid,
  };
}

export function isDatabaseConfigured(): boolean {
  return getSupabaseConfig().configured;
}

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getSupabaseClient(): SupabaseClient {
  const cfg = getSupabaseConfig();
  if (!cfg.configured) {
    throw new DatabaseNotConfiguredError(
      'Online database is not configured yet. Add the required database credentials in server Secrets.'
    );
  }

  const signature = `${cfg.url}|${cfg.serviceRoleKey.slice(0, 12)}|${cfg.serviceRoleKey.length}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(cfg.url, cfg.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  cachedSignature = signature;
  return cachedClient;
}

export function resetSupabaseClientCache(): void {
  cachedClient = null;
  cachedSignature = '';
}

export function isPostgresUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  return code === '23505';
}

export function isPostgresMissingTable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  return code === '42P01' || code === 'PGRST205';
}

export function toDatabaseError(err: unknown, context: string): DatabaseOperationError {
  if (err instanceof DatabaseOperationError) return err;
  if (err && typeof err === 'object') {
    const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (isPostgresMissingTable(err)) {
      return new DatabaseOperationError(
        'Database tables are missing. Run the database setup SQL script first.',
        503,
        'schema_missing'
      );
    }
    if (code === '22P02') {
      return new DatabaseOperationError('Invalid identifier format.', 400, 'invalid_id');
    }
    if (code === '23503') {
      return new DatabaseOperationError('Referenced record does not exist.', 400, 'invalid_reference');
    }
    if (code === '23514') {
      return new DatabaseOperationError('One or more fields failed database validation.', 400, 'validation_error');
    }
    const rawMsg = 'message' in err ? String((err as { message?: unknown }).message) : '';
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|timeout/i.test(rawMsg)) {
      return new DatabaseOperationError(
        `Could not reach the online database while ${context}.`,
        503,
        'database_unreachable'
      );
    }
    console.error(`[yaadse] DB error during ${context}:`, code || 'unknown', rawMsg.slice(0, 200));
  } else {
    console.error(`[yaadse] DB error during ${context}:`, String(err).slice(0, 200));
  }
  return new DatabaseOperationError(`Database error while ${context}.`, 500, 'database_error');
}

export async function checkDatabaseHealth(): Promise<{
  configured: boolean;
  reachable: boolean;
  schemaReady: boolean;
  error: string | null;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      reachable: false,
      schemaReady: false,
      error: 'Online database is not configured yet. Add the required database credentials in server Secrets.',
    };
  }

  try {
    const client = getSupabaseClient();
    const { error } = await client.from('elders').select('id', { head: true, count: 'exact' }).limit(1);
    if (error) {
      if (isPostgresMissingTable(error)) {
        return {
          configured: true,
          reachable: true,
          schemaReady: false,
          error: 'Database connected, but tables are missing. Run the database setup SQL script first.',
        };
      }
      const mapped = toDatabaseError(error, 'checking health');
      return {
        configured: true,
        reachable: mapped.code !== 'database_unreachable',
        schemaReady: false,
        error: mapped.message,
      };
    }
    return {
      configured: true,
      reachable: true,
      schemaReady: true,
      error: null,
    };
  } catch (err) {
    const mapped =
      err instanceof DatabaseNotConfiguredError
        ? { message: err.message, code: err.code }
        : toDatabaseError(err, 'checking health');
    return {
      configured: cfg.configured,
      reachable: false,
      schemaReady: false,
      error: mapped.message,
    };
  }
}

export function handleRouteDbError(res: Response, err: unknown): boolean {
  if (err instanceof DatabaseNotConfiguredError) {
    res.status(503).json({
      ok: false,
      code: err.code,
      error: err.message,
    });
    return true;
  }
  if (err instanceof DatabaseOperationError) {
    res.status(err.status).json({
      ok: false,
      code: err.code,
      error: err.message,
    });
    return true;
  }
  return false;
}
