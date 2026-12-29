import { Router } from 'express';
import {
  clearRefreshCookie,
  createEphemeralAuthClient,
  getPublicAppOrigin,
  getRefreshTokenFromCookie,
  isAdminEmail,
  requireAuth,
  setRefreshCookie,
  toAuthUserProfile,
  verifyAccessToken,
  verifySameOriginForCookieMutation,
  type AuthenticatedRequest,
} from '../auth.ts';
import { normalizeSupportedLanguageCode } from '../sarvam/languages.ts';
import { deleteAccountData, normalizeE164India } from '../store.ts';
import { getSupabaseClient, getSupabaseConfig, handleRouteDbError } from '../supabase.ts';
import { getDemoUserEmail, getDemoUserName } from '../demoAccount.ts';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

// In-memory per-email failed-login throttle (5 failed attempts -> 5-minute cooldown).
const LOGIN_FAIL_WINDOW_MS = 5 * 60_000;
const MAX_FAILED_LOGINS = 5;
const failedLoginTracker = new Map<string, { count: number; resetAt: number }>();

function checkEmailLoginCooldown(email: string): number | null {
  const entry = failedLoginTracker.get(email);
  if (!entry) return null;
  const now = Date.now();
  if (now >= entry.resetAt) {
    failedLoginTracker.delete(email);
    return null;
  }
  if (entry.count >= MAX_FAILED_LOGINS) {
    return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  }
  return null;
}

function recordFailedLogin(email: string): void {
  const now = Date.now();
  if (failedLoginTracker.size > 5000) {
    for (const [k, v] of failedLoginTracker) {
      if (now >= v.resetAt) failedLoginTracker.delete(k);
    }
  }
  const existing = failedLoginTracker.get(email);
  if (!existing || now >= existing.resetAt) {
    failedLoginTracker.set(email, { count: 1, resetAt: now + LOGIN_FAIL_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearFailedLogin(email: string): void {
  failedLoginTracker.delete(email);
}

function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function sanitizeAuthErrorMessage(err: unknown, fallback: string): string {
  const raw =
    err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
      ? err.message
      : '';
  const lower = raw.toLowerCase();
  if (/invalid login credentials|invalid email or password/i.test(lower)) {
    return 'Incorrect email or password.';
  }
  if (/email not confirmed/i.test(lower)) {
    return 'Please verify your email address first using the link we sent to your inbox.';
  }
  if (/already registered|already been registered|user already exists/i.test(lower)) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (/rate limit|too many/i.test(lower)) {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (/password.*weak|password.*short|at least/i.test(lower)) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (/supabase|postgres|jwt|service_role/i.test(lower)) {
    return fallback;
  }
  return raw.trim() ? raw.trim().slice(0, 180) : fallback;
}

function isUnconfirmedEmailError(err: unknown): boolean {
  const raw =
    err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
      ? err.message
      : '';
  return /email not confirmed/i.test(raw);
}

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/signup', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const acceptedTerms = body.acceptedTerms === true;

    if (!fullName || fullName.length < 2) {
      res.status(400).json({ ok: false, error: 'Please enter your full name.' });
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        ok: false,
        error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      });
      return;
    }
    if (!acceptedTerms) {
      res.status(400).json({
        ok: false,
        error: 'Please agree to the Terms of Service and Privacy Policy to continue.',
      });
      return;
    }

    try {
      const authClient = createEphemeralAuthClient();
      const origin = getPublicAppOrigin(req);
      const { data, error } = await authClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${origin}/login?verified=1`,
          data: {
            full_name: fullName,
            preferred_language: 'Hindi',
            timezone: 'Asia/Kolkata',
          },
        },
      });

      if (error) {
        const msg = sanitizeAuthErrorMessage(error, 'Could not create your account right now.');
        const status = /already exists/i.test(msg) ? 409 : 400;
        res.status(status).json({ ok: false, error: msg });
        return;
      }

      if (!data.user) {
        res.status(400).json({ ok: false, error: 'Could not create your account right now.' });
        return;
      }

      // Some configurations return an obfuscated user with empty identities when email already exists.
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        res.status(409).json({
          ok: false,
          error: 'An account with this email already exists. Try signing in instead.',
        });
        return;
      }

      if (data.session?.access_token && data.session?.refresh_token) {
        setRefreshCookie(req, res, data.session.refresh_token, { remember: true });
        res.status(201).json({
          ok: true,
          needsEmailVerification: false,
          accessToken: data.session.access_token,
          user: toAuthUserProfile(data.user),
        });
        return;
      }

      res.status(201).json({
        ok: true,
        needsEmailVerification: true,
        message:
          'Account created. Check your email inbox and click the verification link before signing in.',
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not create your account right now.' });
    }
  });

  router.post('/login', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const rememberMe = body.rememberMe !== false;

    if (!EMAIL_PATTERN.test(email) || !password) {
      res.status(400).json({ ok: false, error: 'Please enter a valid email and password.' });
      return;
    }

    const waitSec = checkEmailLoginCooldown(email);
    if (waitSec !== null) {
      res.setHeader('Retry-After', String(waitSec));
      res.status(429).json({
        ok: false,
        code: 'login_cooldown',
        error: `Too many failed sign-in attempts for this account. Try again in ${Math.ceil(waitSec / 60)} minute(s) or use an email sign-in link.`,
      });
      return;
    }

    try {
      const authClient = createEphemeralAuthClient();
      const { data, error } = await authClient.auth.signInWithPassword({ email, password });
      if (error || !data.session || !data.user) {
        if (isUnconfirmedEmailError(error)) {
          res.status(403).json({
            ok: false,
            code: 'email_not_confirmed',
            error: 'Please verify your email address before signing in.',
          });
          return;
        }
        recordFailedLogin(email);
        res.status(401).json({
          ok: false,
          error: sanitizeAuthErrorMessage(error, 'Incorrect email or password.'),
        });
        return;
      }

      clearFailedLogin(email);
      setRefreshCookie(req, res, data.session.refresh_token, { remember: rememberMe });
      res.json({
        ok: true,
        accessToken: data.session.access_token,
        user: toAuthUserProfile(data.user),
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not sign in right now.' });
    }
  });

  let demoLoginQueue: Promise<void> = Promise.resolve();

  function runSerializedDemoLogin<T>(fn: () => Promise<T>): Promise<T> {
    const next = demoLoginQueue.then(fn, fn);
    demoLoginQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  router.post('/demo', async (req, res) => {
    const supaCfg = getSupabaseConfig();
    if (!supaCfg.configured) {
      res.status(503).json({
        ok: false,
        code: 'database_not_configured',
        error: `Real demo login requires Supabase. Missing: ${supaCfg.missing.join(', ')}.`,
      });
      return;
    }

    const demoEmail = getDemoUserEmail();
    if (!EMAIL_PATTERN.test(demoEmail)) {
      res.status(400).json({
        ok: false,
        code: 'demo_misconfigured',
        error: 'Configured demo email address is invalid.',
      });
      return;
    }

    if (isAdminEmail(demoEmail)) {
      res.status(403).json({
        ok: false,
        code: 'demo_misconfigured',
        error: 'Demo account email must not match ADMIN_EMAIL.',
      });
      return;
    }

    try {
      const result = await runSerializedDemoLogin(async () => {
        const admin = getSupabaseClient();
        const authClient = createEphemeralAuthClient();

        // 1. Ensure the demo user exists and is already confirmed BEFORE calling generateLink.
        // Calling updateUserById({ email_confirm: true }) after generateLink wipes the token in GoTrue.
        const defaultMeta = {
          full_name: getDemoUserName(),
          preferred_language: 'Hindi',
          timezone: 'Asia/Kolkata',
          is_demo: true,
          accepted_terms_at: new Date().toISOString(),
        };
        const { error: createErr } = await admin.auth.admin.createUser({
          email: demoEmail,
          email_confirm: true,
          user_metadata: defaultMeta,
        });
        if (createErr && !/already registered|already been registered|already exists/i.test(createErr.message)) {
          throw new Error(createErr.message);
        }

        // 2. Generate a fresh magiclink token, ensuring any metadata/confirmation fix runs
        // strictly BEFORE generating the token we verify.
        let linkData: Awaited<ReturnType<typeof admin.auth.admin.generateLink>>['data'] | null = null;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const { data, error: linkErr } = await admin.auth.admin.generateLink({
            type: 'magiclink',
            email: demoEmail,
          });
          if (linkErr || !data?.properties?.hashed_token || !data.user) {
            throw new Error(linkErr?.message || 'Could not initialize demo sign-in.');
          }

          const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
          const needsFix = meta.is_demo !== true || !data.user.email_confirmed_at;
          if (needsFix && attempt === 0) {
            await admin.auth.admin.updateUserById(data.user.id, {
              email_confirm: true,
              user_metadata: {
                ...meta,
                full_name:
                  typeof meta.full_name === 'string' && meta.full_name.trim()
                    ? meta.full_name
                    : getDemoUserName(),
                preferred_language:
                  typeof meta.preferred_language === 'string' && meta.preferred_language.trim()
                    ? meta.preferred_language
                    : 'Hindi',
                timezone:
                  typeof meta.timezone === 'string' && meta.timezone.trim()
                    ? meta.timezone
                    : 'Asia/Kolkata',
                is_demo: true,
                accepted_terms_at:
                  typeof meta.accepted_terms_at === 'string'
                    ? meta.accepted_terms_at
                    : new Date().toISOString(),
              },
            });
            // Always regenerate after updateUserById so the token is fresh and un-invalidated.
            continue;
          }

          linkData = data;
          break;
        }

        if (!linkData?.properties?.hashed_token) {
          throw new Error('Could not generate a valid demo sign-in token.');
        }

        const verificationType =
          linkData.properties.verification_type === 'signup' ? 'signup' : 'magiclink';

        // 3. Exchange the freshly generated token immediately (no intervening user writes).
        let otpRes = await authClient.auth.verifyOtp({
          token_hash: linkData.properties.hashed_token,
          type: verificationType,
        });

        // 4. Fallback to email_otp if token_hash check failed on this GoTrue version.
        if (
          (otpRes.error || !otpRes.data?.session || !otpRes.data.user) &&
          linkData.properties.email_otp
        ) {
          otpRes = await authClient.auth.verifyOtp({
            email: demoEmail,
            token: linkData.properties.email_otp,
            type: 'email',
          });
        }

        return otpRes;
      });

      if (result.error || !result.data?.session || !result.data.user) {
        res.status(401).json({
          ok: false,
          error: sanitizeAuthErrorMessage(result.error, 'Could not sign in to the demo account.'),
        });
        return;
      }

      const profile = toAuthUserProfile(result.data.user);
      setRefreshCookie(req, res, result.data.session.refresh_token, { remember: true });
      res.json({
        ok: true,
        accessToken: result.data.session.access_token,
        user: { ...profile, isDemo: true, isAdmin: false },
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not sign in to the demo account right now.' });
    }
  });

  router.post('/magic-link', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
      return;
    }

    try {
      const authClient = createEphemeralAuthClient();
      const origin = getPublicAppOrigin(req);
      await authClient.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${origin}/login?magic=1`,
        },
      });
      res.json({
        ok: true,
        message: 'If an account exists for that email address, we sent a one-click sign-in link.',
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.json({
        ok: true,
        message: 'If an account exists for that email address, we sent a one-click sign-in link.',
      });
    }
  });

  router.post('/resend-verification', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
      return;
    }

    try {
      const authClient = createEphemeralAuthClient();
      const origin = getPublicAppOrigin(req);
      await authClient.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: `${origin}/login?verified=1`,
        },
      });
      res.json({
        ok: true,
        message:
          'If your account is still awaiting confirmation, we sent a fresh verification email.',
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.json({
        ok: true,
        message:
          'If your account is still awaiting confirmation, we sent a fresh verification email.',
      });
    }
  });

  router.post('/exchange-session', async (req, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';
    const rememberMe = body.rememberMe !== false;

    if (!accessToken || accessToken.length < 20) {
      res.status(400).json({ ok: false, error: 'Sign-in link is invalid or incomplete.' });
      return;
    }

    try {
      if (refreshToken && refreshToken.length >= 10) {
        const authClient = createEphemeralAuthClient();
        const { data, error } = await authClient.auth.refreshSession({
          refresh_token: refreshToken,
        });
        if (!error && data.session && data.user) {
          setRefreshCookie(req, res, data.session.refresh_token, { remember: rememberMe });
          res.json({
            ok: true,
            accessToken: data.session.access_token,
            user: toAuthUserProfile(data.user),
          });
          return;
        }
      }

      const verifiedUser = await verifyAccessToken(accessToken);
      if (!verifiedUser) {
        res.status(401).json({
          ok: false,
          error: 'This sign-in or verification link has expired. Please request a fresh one.',
        });
        return;
      }

      res.json({
        ok: true,
        accessToken,
        user: verifiedUser,
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(401).json({
        ok: false,
        error: 'Could not complete sign-in from this link. Please sign in below.',
      });
    }
  });

  router.post('/refresh', async (req, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }

    const refreshToken = getRefreshTokenFromCookie(req);
    if (!refreshToken) {
      res.status(401).json({ ok: false, code: 'no_session', error: 'No active session.' });
      return;
    }

    try {
      const authClient = createEphemeralAuthClient();
      const { data, error } = await authClient.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (error || !data.session || !data.user) {
        clearRefreshCookie(req, res);
        res.status(401).json({
          ok: false,
          code: 'session_expired',
          error: 'Your session expired. Please sign in again.',
        });
        return;
      }

      setRefreshCookie(req, res, data.session.refresh_token);
      res.json({
        ok: true,
        accessToken: data.session.access_token,
        user: toAuthUserProfile(data.user),
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      clearRefreshCookie(req, res);
      res.status(401).json({ ok: false, code: 'session_expired', error: 'Session refresh failed.' });
    }
  });

  router.post('/logout', async (req: AuthenticatedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }

    const everywhere = req.body?.everywhere === true;
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    const bearer = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (everywhere && bearer) {
      try {
        const admin = getSupabaseClient();
        await admin.auth.admin.signOut(bearer, 'global');
      } catch {
        // Always proceed to clear local session cookie cleanly.
      }
    }

    clearRefreshCookie(req, res);
    res.json({ ok: true });
  });

  router.post('/forgot-password', async (req, res) => {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase().slice(0, 160)
        : '';
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
      return;
    }

    try {
      const authClient = createEphemeralAuthClient();
      const origin = getPublicAppOrigin(req);
      await authClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/reset-password`,
      });
      res.json({
        ok: true,
        message:
          'If an account exists for that email address, we have sent a password reset link.',
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.json({
        ok: true,
        message:
          'If an account exists for that email address, we have sent a password reset link.',
      });
    }
  });

  router.post('/reset-password', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    const tokenHash = typeof body.tokenHash === 'string' ? body.tokenHash.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if ((!accessToken || accessToken.length < 20) && (!tokenHash || tokenHash.length < 16)) {
      res.status(400).json({
        ok: false,
        error: 'Reset link is missing or invalid. Request a new password reset email.',
      });
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        ok: false,
        error: `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      });
      return;
    }

    try {
      let userId: string | null = null;
      if (accessToken && accessToken.length >= 20) {
        const verified = await verifyAccessToken(accessToken);
        userId = verified?.id ?? null;
      } else if (tokenHash) {
        const authClient = createEphemeralAuthClient();
        const { data, error } = await authClient.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery',
        });
        if (!error && data.user) {
          userId = data.user.id;
        }
      }

      if (!userId) {
        res.status(401).json({
          ok: false,
          error: 'This reset link has expired. Please request a new password reset email.',
        });
        return;
      }

      const admin = getSupabaseClient();
      const { error } = await admin.auth.admin.updateUserById(userId, {
        password: newPassword,
      });
      if (error) {
        res.status(400).json({
          ok: false,
          error: sanitizeAuthErrorMessage(error, 'Could not update your password.'),
        });
        return;
      }

      clearRefreshCookie(req, res);
      res.json({ ok: true, message: 'Password updated. You can now sign in with your new password.' });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not update your password.' });
    }
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ ok: true, user: req.authUser });
  });

  router.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const body = (req.body ?? {}) as Record<string, unknown>;

    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : '';
    const preferredLanguageRaw =
      typeof body.preferredLanguage === 'string' ? body.preferredLanguage.trim() : 'Hindi';
    const timezoneRaw =
      typeof body.timezone === 'string' ? body.timezone.trim() : 'Asia/Kolkata';

    if (!fullName || fullName.length < 2) {
      res.status(400).json({ ok: false, error: 'Full name must be at least 2 characters.' });
      return;
    }

    let phoneE164 = '';
    if (phoneRaw) {
      const normalized = normalizeE164India(phoneRaw);
      if (!normalized) {
        res.status(400).json({
          ok: false,
          error: 'Enter a valid 10-digit Indian mobile number, or leave it blank.',
        });
        return;
      }
      phoneE164 = normalized;
    }

    const preferredLanguage = normalizeSupportedLanguageCode(preferredLanguageRaw)
      ? preferredLanguageRaw
      : 'Hindi';
    const timezone = isValidTimeZone(timezoneRaw) ? timezoneRaw : 'Asia/Kolkata';

    try {
      const admin = getSupabaseClient();
      const { data: existing, error: fetchErr } = await admin.auth.admin.getUserById(userId);
      if (fetchErr || !existing.user) {
        res.status(404).json({ ok: false, error: 'Account not found.' });
        return;
      }

      const prevMeta = (existing.user.user_metadata ?? {}) as Record<string, unknown>;
      const { data: updated, error: updateErr } = await admin.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...prevMeta,
          full_name: fullName,
          phone_e164: phoneE164,
          preferred_language: preferredLanguage,
          timezone,
        },
      });

      if (updateErr || !updated.user) {
        res.status(400).json({
          ok: false,
          error: sanitizeAuthErrorMessage(updateErr, 'Could not update your profile.'),
        });
        return;
      }

      res.json({ ok: true, user: toAuthUserProfile(updated.user) });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not update your profile.' });
    }
  });

  router.post('/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.isDemo) {
      res.status(403).json({
        ok: false,
        error: 'Password changes are disabled for the shared demo account.',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword) {
      res.status(400).json({ ok: false, error: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        ok: false,
        error: `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      });
      return;
    }
    if (currentPassword === newPassword) {
      res.status(400).json({
        ok: false,
        error: 'New password must be different from your current password.',
      });
      return;
    }

    try {
      const authClient = createEphemeralAuthClient();
      const verifyRes = await authClient.auth.signInWithPassword({
        email: authUser.email,
        password: currentPassword,
      });
      if (verifyRes.error || !verifyRes.data.user) {
        res.status(401).json({ ok: false, error: 'Current password is incorrect.' });
        return;
      }

      const admin = getSupabaseClient();
      const { error: updErr } = await admin.auth.admin.updateUserById(authUser.id, {
        password: newPassword,
      });
      if (updErr) {
        res.status(400).json({
          ok: false,
          error: sanitizeAuthErrorMessage(updErr, 'Could not change your password.'),
        });
        return;
      }

      // Revoke older sessions everywhere before issuing a clean fresh session.
      if (req.authToken) {
        await admin.auth.admin.signOut(req.authToken, 'global').catch(() => {});
      }

      const fresh = await authClient.auth.signInWithPassword({
        email: authUser.email,
        password: newPassword,
      });
      if (fresh.data.session?.refresh_token && fresh.data.session?.access_token) {
        setRefreshCookie(req, res, fresh.data.session.refresh_token, { remember: true });
        res.json({
          ok: true,
          accessToken: fresh.data.session.access_token,
          message: 'Password updated successfully.',
        });
        return;
      }

      res.json({ ok: true, message: 'Password updated successfully.' });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not change your password.' });
    }
  });

  router.delete('/account', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.isDemo) {
      res.status(403).json({
        ok: false,
        error: 'Account deletion is disabled for the shared demo account.',
      });
      return;
    }
    const confirmText =
      typeof req.body?.confirmText === 'string' ? req.body.confirmText.trim() : '';

    if (confirmText !== 'DELETE') {
      res.status(400).json({
        ok: false,
        error: 'Type DELETE to confirm permanent account deletion.',
      });
      return;
    }

    try {
      await deleteAccountData(authUser.id);
      const admin = getSupabaseClient();
      const { error } = await admin.auth.admin.deleteUser(authUser.id);
      if (error) {
        res.status(500).json({
          ok: false,
          error: sanitizeAuthErrorMessage(error, 'Could not delete your account right now.'),
        });
        return;
      }

      clearRefreshCookie(req, res);
      res.json({ ok: true, message: 'Your account and all associated family data have been deleted.' });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not delete your account right now.' });
    }
  });

  return router;
}
