import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import type { Env, UserSession, UserRole, WorkspaceRole } from './types';
import { resolveAccessUser, getAdminConfigForEmail, hashString } from './auth/access';
import { DbRepo } from './db/repo';
import { handleGraphQLRequest } from './graphql/resolvers';
import { blobRouter } from './rest/blobs';
import { taskRouter } from './rest/tasks';
import { visionRouter } from './rest/vision';
import { scorecardRouter } from './rest/scorecards';
import { rocksRouter } from './rest/rocks';
import { meetingsRouter } from './rest/meetings';
import { mcpRouter } from './mcp/server';
import { calendarRouter } from './modules/calendar';
import { feedbackRouter } from './modules/feedback';
import { orgRouter } from './modules/org';

import {
  sanitizeHeaderValue,
  sanitizeString,
  isValidEmail,
  hashPassword,
  verifyPassword,
  passwordNeedsRehash,
  validatePasswordPolicy,
  throttleRetryAfter,
  recordThrottleFailure,
  clearThrottle,
} from './utils/security';
import { sendPasswordResetEmail, sendInviteEmail, sendMagicLinkEmail } from './email/smtp';

// Export Durable Object class so Cloudflare Workers runtime can bind it
export { WorkspaceSyncDO } from './do/WorkspaceSyncDO';

const app = new Hono<{
  Bindings: Env;
  Variables: {
    user: UserSession;
    repo: DbRepo;
  };
}>();

function getEffectiveUserRole(actor: UserSession | undefined): UserRole {
  if (!actor || actor.id === 'usr_anonymous') return 'guest';
  // Founder e-mails are only authoritative for identities proven by the edge (Cloudflare Access / API key).
  // A password session is trusted for exactly the role stored in the database, never for an e-mail claim.
  if (actor.email && actor.authProvider !== 'session-token') {
    const adminCfg = getAdminConfigForEmail(actor.email);
    if (adminCfg) return adminCfg.role;
  }
  return actor.role || 'member';
}

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/** HttpOnly session cookie; Secure whenever the request is HTTPS or the worker runs in production. */
function sessionCookie(c: any, token: string): string {
  const secure = c.env?.ENVIRONMENT === 'production' || String(c.req.url).startsWith('https://');
  return `pmtool_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure ? '; Secure' : ''}`;
}

function clearSessionCookie(c: any): string {
  const secure = c.env?.ENVIRONMENT === 'production' || String(c.req.url).startsWith('https://');
  return `pmtool_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure ? '; Secure' : ''}`;
}

function getRequestSessionToken(c: any): string {
  const authHeader = c.req.header('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) return authHeader.substring(7).trim();
  const custom = c.req.header('x-session-token');
  if (custom) return custom.trim();
  const cookie = (c.req.header('cookie') || '').split(';').map((s: string) => s.trim()).find((s: string) => s.startsWith('pmtool_session='));
  return cookie ? cookie.split('=')[1] : '';
}

function clientIp(c: any): string {
  return sanitizeHeaderValue(c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'unknown', 64).split(',')[0].trim() || 'unknown';
}

/** Public self-service sign-up is closed in production unless ALLOW_SIGNUP=true. Invitations always work. */
function isSignupOpen(env: Env): boolean {
  const flag = String((env as any).ALLOW_SIGNUP ?? '').toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return env.ENVIRONMENT !== 'production';
}

/** Only non-production deployments that opt in (or tests) may echo sign-in links in the API response. */
function exposeDevLinks(env: Env): boolean {
  return env.ENVIRONMENT === 'test' || String((env as any).AUTH_DEV_LINKS ?? '').toLowerCase() === 'true';
}

function isReservedIdentityEmail(email: string): boolean {
  return Boolean(getAdminConfigForEmail(email)) || email.includes('@agent.');
}

function publicUser(user: any, adminCfg?: any) {
  return {
    id: user.id,
    name: user.name || adminCfg?.name || 'User',
    email: user.email,
    avatarUrl: user.avatar_url,
    avatar_url: user.avatar_url,
    role: user.role || 'member',
    jobTitle: user.job_title,
    job_title: user.job_title,
    department: user.department,
    status: user.status || 'active',
  };
}

const GENERIC_SIGN_IN_ERROR = 'Incorrect email or password.';

// Global error handler with production stack shielding
app.onError((err, c) => {
  console.error('💥 Uncaught Worker API Error:', err);
  const isProd = c.env?.ENVIRONMENT === 'production';
  const res = c.json({
    error: isProd ? 'Internal Server Error' : err.message,
    ...(isProd ? {} : { stack: err.stack }),
  }, 500);
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-XSS-Protection', '1; mode=block');
  res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  return res;
});

// Global middleware: Logger, CORS, Security Headers & Edge Cache Invariants
app.use('*', logger());
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'x-operation-name', 'x-user-email', 'x-user-name', 'x-agent-id', 'x-agent-name', 'x-agent-email', 'x-api-key', 'x-pmtool-api-key', 'cf-access-jwt-assertion', 'cf-access-authenticated-user-email', 'if-none-match'],
    exposeHeaders: ['ETag', 'Content-Length', 'Cache-Control', 'Content-Disposition'],
  })
);

// Security & Edge Caching Headers Middleware
app.use('*', async (c, next) => {
  // Pre-set standard security headers in context
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-XSS-Protection', '1; mode=block');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  c.header('Permissions-Policy', 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()');

  const path = new URL(c.req.raw.url).pathname;
  const isDynamic =
    path.startsWith('/api/') ||
    path === '/api' ||
    path === '/graphql' ||
    path.startsWith('/mcp') ||
    path.startsWith('/sync') ||
    path.startsWith('/socket.io') ||
    path === '/health';

  const isBlobDownload = path.match(/^\/api\/workspaces\/[^/]+\/blobs\/[^/]+$/) && c.req.method === 'GET';

  if (isDynamic && !isBlobDownload) {
    c.header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    c.header('Pragma', 'no-cache');
    c.header('Expires', '0');
  }

  await next();

  // Enforce security & cache headers on outgoing Response object
  if (c.res) {
    c.res.headers.set('X-Content-Type-Options', 'nosniff');
    c.res.headers.set('X-Frame-Options', 'DENY');
    c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.res.headers.set('X-XSS-Protection', '1; mode=block');
    c.res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

    if (isDynamic && !isBlobDownload) {
      c.res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      c.res.headers.set('Pragma', 'no-cache');
      c.res.headers.set('Expires', '0');
    }
  }
});


let cachedRepo: DbRepo | null = null;
let lastDb: any = null;
function getRepo(db: any): DbRepo {
  if (cachedRepo && lastDb === db) return cachedRepo;
  cachedRepo = new DbRepo(db);
  lastDb = db;
  return cachedRepo;
}

// Auth & Database Context Middleware
app.use('*', async (c, next) => {
  // If DB is bound, instantiate repository
  if (c.env.DB) {
    const repo = getRepo(c.env.DB);
    c.set('repo', repo);

    const user = await resolveAccessUser(c);
    c.set('user', user);

    // Auto-provision user in D1 in the background (authenticated non-anonymous users only)
    if (user && user.id !== 'usr_anonymous' && user.id !== 'usr_anon') {
      try {
        if (c.executionCtx?.waitUntil) {
          c.executionCtx.waitUntil(repo.ensureUser(user));
        } else {
          await repo.ensureUser(user).catch(() => {});
        }
      } catch {
        await repo.ensureUser(user).catch(() => {});
      }
    }
  }
  await next();
});

// Health check & Isolate status
app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    runtime: 'cloudflare-isolates',
    edgePoP: c.req.raw.cf?.colo || 'local',
    app: c.env.APP_NAME || 'PMTool',
  });
});

// Authenticated User & SSO Session Profile Endpoint
app.get('/api/auth/me', async (c) => {
  const user = c.get('user');
  const repo = c.get('repo');
  const isCfAccess = !!c.req.header('cf-access-jwt-assertion') || !!c.req.header('cf-access-authenticated-user-email');
  
  let dbUser = null;
  if (repo && user?.id) {
    dbUser = await repo.getUserById(user.id);
  }

  return c.json({
    authenticated: user.id !== 'usr_anonymous',
    user: dbUser ? {
      id: dbUser.id,
      name: (user.authProvider === 'api-key' && (c.req.header('x-agent-name') || c.req.header('x-user-name'))) ? user.name : dbUser.name,
      email: dbUser.email,
      avatarUrl: dbUser.avatar_url || user.avatarUrl,
      role: (user.authProvider === 'api-key' && user.role) ? user.role : dbUser.role,
      jobTitle: (user.authProvider === 'api-key' && user.jobTitle) ? user.jobTitle : dbUser.job_title,
      department: (user.authProvider === 'api-key' && user.department) ? user.department : dbUser.department,
      status: dbUser.status,
      lastSeenAt: dbUser.last_seen_at
    } : user,
    authProvider: user.authProvider || (isCfAccess ? 'cloudflare-access-sso' : 'local-dev'),
    domain: c.env.APP_DOMAIN || 'execution-os.example.com',
  });
});

// Public auth capabilities, used by the sign-in screen to show only the flows that really work.
app.get('/api/auth/config', (c) => {
  const env = c.env;
  const emailConfigured = Boolean(env.SMTP_USER && env.SMTP_PASS);
  const mailDeliverable = emailConfigured || env.ENVIRONMENT !== 'production';
  return c.json({
    signupOpen: isSignupOpen(env),
    passwordMinLength: 8,
    emailFlows: mailDeliverable,
    ssoLabel: String(env.CF_ACCESS_TEAM_NAME || '').trim() && String(env.CF_ACCESS_TEAM_NAME).trim() !== 'vollko' ? 'Cloudflare Access' : null,
  });
});

// Direct User Registration Endpoint
app.post('/api/auth/register', async (c) => {
  const repo = c.get('repo');
  if (!repo) return c.json({ error: 'Database service unavailable' }, 500);

  if (!isSignupOpen(c.env)) {
    return c.json({ error: 'Sign-up is by invitation only. Ask an administrator to invite you.', signupClosed: true }, 403);
  }

  const ipKey = `register:ip:${clientIp(c)}`;
  const wait = throttleRetryAfter(ipKey, 10);
  if (wait) {
    c.header('Retry-After', String(wait));
    return c.json({ error: 'Too many sign-up attempts. Please try again later.', retryAfter: wait }, 429);
  }
  recordThrottleFailure(ipKey);

  const body = await c.req.json().catch(() => ({}));
  const name = sanitizeString(body.name || '', 100);
  const rawEmail = sanitizeString(body.email || '', 150).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const jobTitle = sanitizeString(body.job_title || 'Team Member', 100);
  const department = sanitizeString(body.department || 'Operations', 100);

  if (!name || !isValidEmail(rawEmail)) {
    return c.json({ error: 'Enter your full name and a valid email address.' }, 400);
  }
  const policyError = validatePasswordPolicy(password);
  if (policyError) {
    return c.json({ error: policyError }, 400);
  }

  // Self-service accounts are always plain members. Elevated roles are granted by administrators only,
  // and founder / agent identities can never be claimed by an unverified sign-up.
  const existing = await repo.getUserByEmail(rawEmail);
  if (existing || isReservedIdentityEmail(rawEmail)) {
    return c.json({ error: 'An account with this email already exists. Try signing in instead.' }, 409);
  }

  const user = await repo.createUser({
    name,
    email: rawEmail,
    password_hash: await hashPassword(password),
    role: 'member',
    job_title: jobTitle,
    department,
  });

  const token = await repo.createSession(user.id);
  c.header('Set-Cookie', sessionCookie(c, token));

  return c.json({ success: true, token, user: publicUser(user) });
});

// Direct User Login Endpoint (Strict Password Authentication)
let dummyPasswordHash: string | null = null;

app.post('/api/auth/login', async (c) => {
  try {
    const repo = c.get('repo');
    if (!repo) return c.json({ error: 'Database service unavailable' }, 500);

    const body = await c.req.json().catch(() => ({}));
    const email = sanitizeString(body.email || '', 150).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';

    if (!isValidEmail(email)) {
      return c.json({ error: 'Enter a valid email address.' }, 400);
    }

    // Online guessing protection: per account and (more leniently, for shared offices) per address.
    const emailKey = `login:email:${email}`;
    const ipKey = `login:ip:${clientIp(c)}`;
    const wait = Math.max(throttleRetryAfter(emailKey), throttleRetryAfter(ipKey, 40));
    if (wait) {
      c.header('Retry-After', String(wait));
      const mins = Math.ceil(wait / 60);
      return c.json({ error: `Too many sign-in attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, retryAfter: wait }, 429);
    }
    const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => {
      recordThrottleFailure(emailKey);
      recordThrottleFailure(ipKey);
      return c.json({ error, ...extra }, status as any);
    };

    const user = await repo.getUserByEmail(email);

    if (!user) {
      // Equalise timing with the real path so response time does not reveal which accounts exist.
      if (!dummyPasswordHash) dummyPasswordHash = await hashPassword('timing-equaliser');
      await verifyPassword(password, dummyPasswordHash);
      return fail(401, GENERIC_SIGN_IN_ERROR);
    }

    let activeUser: any = user;

    if (!user.password_hash) {
      // Invited, federated or admin-created account: a password can only be set with a valid invite or reset token.
      const inviteToken = sanitizeString(body.inviteToken || body.token || '', 200);
      const resetToken = sanitizeString(body.resetToken || '', 200);

      if (inviteToken) {
        const policyError = validatePasswordPolicy(password);
        if (policyError) return c.json({ error: policyError, requiresPasswordSetup: true }, 400);
        const pendingInvite = await repo.peekInvite(inviteToken);
        const invite = pendingInvite?.email.toLowerCase() === email
          ? await repo.validateInvite(inviteToken)
          : null;
        if (!invite) {
          return fail(400, 'This invitation link is invalid or has expired.');
        }
        const newHash = await hashPassword(password);
        await repo.updateUser(user.id, { password_hash: newHash });
        activeUser = { ...user, password_hash: newHash };
      } else if (resetToken) {
        const policyError = validatePasswordPolicy(password);
        if (policyError) return c.json({ error: policyError, requiresPasswordSetup: true }, 400);
        const resetRecord = await repo.validatePasswordResetToken(resetToken);
        if (!resetRecord || resetRecord.email.toLowerCase() !== email) {
          return fail(400, 'This password reset link is invalid or has expired.');
        }
        const updatedUser = await repo.consumePasswordResetToken(resetToken, await hashPassword(password));
        if (!updatedUser) return c.json({ error: 'Could not update the password. Please try again.' }, 500);
        activeUser = updatedUser;
      } else {
        if (!dummyPasswordHash) dummyPasswordHash = await hashPassword('timing-equaliser');
        await verifyPassword(password, dummyPasswordHash);
        return fail(401, GENERIC_SIGN_IN_ERROR);
      }
    } else {
      if (!password || !(await verifyPassword(password, user.password_hash))) {
        return fail(401, GENERIC_SIGN_IN_ERROR);
      }
      if (passwordNeedsRehash(user.password_hash)) {
        // Transparently upgrade legacy hashes now that we hold the plaintext.
        try {
          const upgraded = await hashPassword(password);
          await repo.updateUser(user.id, { password_hash: upgraded });
        } catch (e) {
          console.warn('Password hash upgrade skipped:', e);
        }
      }
    }

    // Credentials are valid from here on; tell suspended users why they cannot continue.
    if (activeUser.status === 'suspended') {
      return c.json({ error: 'This account has been suspended. Contact an administrator.', suspended: true }, 403);
    }

    clearThrottle(emailKey);
    const userId = activeUser.id || `usr_${hashString(email)}`;
    const token = await repo.createSession(userId);
    c.header('Set-Cookie', sessionCookie(c, token));

    return c.json({ success: true, token, user: publicUser({ ...activeUser, id: userId }) });
  } catch (err: any) {
    console.error('Error during login:', err);
    return c.json({ error: 'Sign-in is temporarily unavailable. Please try again.' }, 500);
  }
});

// Change Password Endpoint
app.post('/api/auth/change-password', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  if (!repo || !user || user.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }
  const body = await c.req.json().catch(() => ({}));
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  const policyError = validatePasswordPolicy(newPassword);
  if (policyError) {
    return c.json({ error: policyError }, 400);
  }

  const key = `chpw:${user.id}`;
  const wait = throttleRetryAfter(key);
  if (wait) {
    c.header('Retry-After', String(wait));
    return c.json({ error: 'Too many attempts. Try again later.', retryAfter: wait }, 429);
  }

  const existing = await repo.getUserById(user.id);
  if (!existing) return c.json({ error: 'User not found.' }, 404);

  if (existing.password_hash) {
    const valid = await verifyPassword(currentPassword, existing.password_hash);
    if (!valid) {
      recordThrottleFailure(key);
      return c.json({ error: 'Current password is incorrect.' }, 401);
    }
  }

  const newHash = await hashPassword(newPassword);
  await repo.updateUser(user.id, { password_hash: newHash });
  // A password change signs every other device out; the current session stays.
  await repo.deleteSessionsForUser(user.id, getRequestSessionToken(c) || undefined).catch(() => 0);
  clearThrottle(key);
  return c.json({ success: true, message: 'Password updated successfully.' });
});

// Forgot Password - Send 15-min Reset Token via SMTP Email
const FORGOT_PASSWORD_MESSAGE = 'If an account exists for that address, a reset link is on its way. It stays valid for 15 minutes.';

app.post('/api/auth/forgot-password', async (c) => {
  const repo = c.get('repo');
  if (!repo) return c.json({ error: 'Database service unavailable' }, 500);

  const body = await c.req.json().catch(() => ({}));
  const email = sanitizeString(body.email || '', 150).toLowerCase();

  if (!isValidEmail(email)) {
    return c.json({ error: 'Enter a valid email address.' }, 400);
  }

  // Same answer whether or not the account exists, and whether or not we are rate limiting,
  // so this endpoint cannot be used to enumerate accounts or to flood a mailbox.
  const key = `forgot:${email}`;
  if (throttleRetryAfter(key, 5)) {
    return c.json({ success: true, message: FORGOT_PASSWORD_MESSAGE });
  }
  recordThrottleFailure(key);

  try {
    let user = await repo.getUserByEmail(email);
    const adminCfg = getAdminConfigForEmail(email);
    if (!user && adminCfg) {
      // Founder bootstrap: ownership of the mailbox, proven through the reset link, is what activates the account.
      user = await repo.createUser({
        name: adminCfg.name,
        email,
        role: adminCfg.role,
        job_title: adminCfg.jobTitle,
        department: adminCfg.department,
      });
    }
    if (user && user.status !== 'suspended') {
      const token = await repo.createPasswordResetToken(email, 15);
      const emailRes = await sendPasswordResetEmail(email, token, c.env);
      if (!emailRes.success) console.error('Password reset email failed:', emailRes.error);
    }
  } catch (err: any) {
    console.error('Forgot password error:', err);
  }

  return c.json({ success: true, message: FORGOT_PASSWORD_MESSAGE });
});

// Verify Password Reset Token
app.get('/api/auth/verify-reset-token', async (c) => {
  const repo = c.get('repo');
  const token = c.req.query('token') || '';
  if (!repo || !token) return c.json({ valid: false, error: 'This reset link is missing or malformed.' }, 400);

  const record = await repo.validatePasswordResetToken(token);
  if (!record) {
    return c.json({ valid: false, error: 'This reset link has expired or was already used.' }, 400);
  }

  return c.json({ valid: true, email: record.email });
});

// Reset Password with Valid Token
app.post('/api/auth/reset-password', async (c) => {
  const repo = c.get('repo');
  if (!repo) return c.json({ error: 'Database service unavailable' }, 500);

  const body = await c.req.json().catch(() => ({}));
  const token = sanitizeString(body.token || '', 200);
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!token) {
    return c.json({ error: 'This reset link is missing or malformed.' }, 400);
  }

  const policyError = validatePasswordPolicy(newPassword);
  if (policyError) {
    return c.json({ error: policyError }, 400);
  }

  const record = await repo.validatePasswordResetToken(token);
  if (!record) {
    return c.json({ error: 'This reset link has expired or was already used.' }, 400);
  }

  const newHash = await hashPassword(newPassword);
  const updatedUser = await repo.consumePasswordResetToken(token, newHash);
  if (!updatedUser) {
    return c.json({ error: 'Could not update the password. Please try again.' }, 500);
  }

  if (updatedUser.status === 'suspended') {
    return c.json({ error: 'This account has been suspended. Contact an administrator.', suspended: true }, 403);
  }

  // Whoever knew the old password (or stole a session) is signed out everywhere.
  await repo.deleteSessionsForUser(updatedUser.id).catch(() => 0);
  const sessionToken = await repo.createSession(updatedUser.id);
  c.header('Set-Cookie', sessionCookie(c, sessionToken));

  return c.json({
    success: true,
    token: sessionToken,
    message: 'Password updated. You are signed in.',
    user: publicUser(updatedUser),
  });
});

// Magic Link: e-mailed one-time sign-in link (never returned to the requester in production).
const MAGIC_LINK_MESSAGE = 'If an account exists for that address, a sign-in link is on its way. It stays valid for 15 minutes.';

app.post('/api/auth/magic-link', async (c) => {
  const repo = c.get('repo');
  if (!repo) return c.json({ error: 'Service unavailable' }, 500);

  const body = await c.req.json().catch(() => ({}));
  const email = sanitizeString(body.email || '', 150).toLowerCase();

  if (!isValidEmail(email)) {
    return c.json({ error: 'Enter a valid email address.' }, 400);
  }

  const key = `magic:${email}`;
  const generic: Record<string, unknown> = { success: true, message: MAGIC_LINK_MESSAGE };
  if (throttleRetryAfter(key, 5)) return c.json(generic);
  recordThrottleFailure(key);

  try {
    const user = await repo.getUserByEmail(email);
    if (user && user.status !== 'suspended') {
      const ws = await repo.getWorkspaceById('ws_main');
      const token = await repo.createInvite(email, ws?.id || 'ws_main', 'writer', 15);
      const mail = await sendMagicLinkEmail(email, token, c.env);
      if (!mail.success) console.error('Magic link email failed:', mail.error);
      if (exposeDevLinks(c.env)) {
        generic.token = token;
        generic.magicUrl = `/api/auth/verify-magic-link?token=${token}`;
      }
    }
  } catch (err) {
    console.error('Magic link error:', err);
  }

  return c.json(generic);
});

// Verify Magic Link (POST: used by the app after the e-mailed link opens; immune to mail-scanner prefetch)
app.post('/api/auth/verify-magic-link', async (c) => {
  const repo = c.get('repo');
  if (!repo) return c.json({ error: 'Service unavailable' }, 500);
  const body = await c.req.json().catch(() => ({}));
  const token = sanitizeString(body.token || '', 200);
  if (!token) return c.json({ error: 'This sign-in link is missing or malformed.' }, 400);

  const key = `magic-verify:${clientIp(c)}`;
  const wait = throttleRetryAfter(key, 20);
  if (wait) {
    c.header('Retry-After', String(wait));
    return c.json({ error: 'Too many attempts. Please try again later.', retryAfter: wait }, 429);
  }

  const invite = await repo.validateInvite(token);
  const user = invite ? await repo.getUserByEmail(invite.email) : null;
  if (!invite || !user) {
    recordThrottleFailure(key);
    return c.json({ error: 'This sign-in link has expired or was already used.' }, 400);
  }
  if (user.status === 'suspended') {
    return c.json({ error: 'This account has been suspended. Contact an administrator.', suspended: true }, 403);
  }

  const sessionToken = await repo.createSession(user.id);
  c.header('Set-Cookie', sessionCookie(c, sessionToken));
  return c.json({ success: true, token: sessionToken, user: publicUser(user) });
});

// Verify Magic Link Endpoint (GET: legacy redirect flow kept for existing links)
app.get('/api/auth/verify-magic-link', async (c) => {
  const repo = c.get('repo');
  const token = c.req.query('token');
  if (!repo || !token) return c.redirect('/?auth_error=invalid_token');

  const invite = await repo.validateInvite(token);
  if (!invite) return c.redirect('/?auth_error=expired_or_used');

  const user = await repo.getUserByEmail(invite.email);
  if (!user) return c.redirect('/?auth_error=invalid_token');
  if (user.status === 'suspended') return c.redirect('/?auth_error=suspended');

  const sessionToken = await repo.createSession(user.id);
  c.header('Set-Cookie', sessionCookie(c, sessionToken));

  return c.redirect(`/#session=${sessionToken}`);
});

// Account switcher (support & demos). Mints a session for another user, so it is super_admin only.
app.post('/api/auth/switch', async (c) => {
  const repo = c.get('repo');
  const currentUser = c.get('user');
  if (!repo) return c.json({ error: 'Service unavailable' }, 500);
  if (!currentUser || currentUser.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required to switch accounts.' }, 401);
  }
  if (getEffectiveUserRole(currentUser) !== 'super_admin') {
    return c.json({ error: 'Forbidden: only super administrators can switch accounts.' }, 403);
  }

  const body = await c.req.json().catch(() => ({}));
  const userId = sanitizeString(body.user_id || '', 100);
  if (!userId) return c.json({ error: 'User ID required' }, 400);

  const user = await repo.getUserById(userId);
  if (!user) return c.json({ error: 'User not found' }, 404);
  if (user.status === 'suspended') return c.json({ error: 'That account is suspended.' }, 403);

  console.warn(`[audit] ${currentUser.email} switched into account ${user.email}`);
  const token = await repo.createSession(user.id);
  c.header('Set-Cookie', sessionCookie(c, token));

  return c.json({ success: true, token, user: publicUser(user) });
});

// Update Current User Profile
app.patch('/api/auth/profile', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  if (!repo || !user || !user.id || user.id === 'usr_anonymous') return c.json({ error: 'Unauthorized' }, 401);

  const body = await c.req.json().catch(() => ({}));
  const updates: any = {};
  if (body.name) updates.name = sanitizeString(body.name, 100);
  if (body.avatar_url) updates.avatar_url = sanitizeString(body.avatar_url, 500);
  if (body.job_title) updates.job_title = sanitizeString(body.job_title, 100);
  if (body.department) updates.department = sanitizeString(body.department, 100);

  const updated = await repo.updateUser(user.id, updates);
  return c.json({ success: true, user: updated });
});

// Cloudflare Access SSO Login Redirection Endpoint
app.get('/api/auth/login', (c) => {
  const teamDomain = String(c.env.CF_ACCESS_TEAM_NAME || '').trim();
  const targetDomain = c.env.APP_DOMAIN || 'execution-os.example.com';
  if (teamDomain && teamDomain !== 'vollko') {
    return c.redirect(`https://${teamDomain}.cloudflareaccess.com/cdn-cgi/access/login/${targetDomain}`);
  }
  return c.redirect('/?auth=login');
});

// Logout Endpoint
app.get('/api/auth/logout', async (c) => {
  const repo = c.get('repo');
  const token = getRequestSessionToken(c);

  if (repo && token) {
    await repo.deleteSession(token).catch(() => {});
  }

  c.header('Set-Cookie', clearSessionCookie(c));

  const raw = String(c.env.CF_ACCESS_TEAM_NAME || c.env.CF_ACCESS_TEAM || '').trim();
  const match = raw.match(/^[a-zA-Z0-9][a-zA-Z0-9\-]{0,62}/);
  const teamDomain = match ? match[0] : '';
  if (teamDomain) {
    return c.redirect(`https://${teamDomain}.cloudflareaccess.com/cdn-cgi/access/logout`);
  }
  return c.redirect('/');
});

app.post('/api/auth/logout', async (c) => {
  const repo = c.get('repo');
  const token = getRequestSessionToken(c);

  if (repo && token) {
    await repo.deleteSession(token).catch(() => {});
  }

  c.header('Set-Cookie', clearSessionCookie(c));
  return c.json({ success: true, message: 'Signed out.' });
});

// User Management Endpoints (Directory, Creation, Updates, Deletion)
app.get('/api/users', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  if (!repo) return c.json({ users: [] });
  if (!user || user.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required. Please sign in.', authenticated: false, users: [] }, 401);
  }

  const [users, tasks] = await Promise.all([
    repo.listAllUsers(),
    repo.getTasks('ws_main').catch(() => [])
  ]);

  // Aggregate workload & task metrics per user
  const usersWithMetrics = users.map(u => {
    const adminCfg = getAdminConfigForEmail(u.email);
    const name = adminCfg ? adminCfg.name : u.name;
    const role = adminCfg ? adminCfg.role : (u.role || 'member');
    const jobTitle = adminCfg ? adminCfg.jobTitle : (u.job_title || 'Team Member');
    const department = adminCfg ? adminCfg.department : (u.department || 'Operations');

    const assignedTasks = (tasks || []).filter(t => 
      t.assignee_id === u.id || 
      (t.assignee_name && t.assignee_name.toLowerCase() === name.toLowerCase()) ||
      (name.toLowerCase().includes('vlad') && (t.assignee_name === 'Vlad' || !t.assignee_name))
    );
    const totalTasks = assignedTasks.length;
    const completedTasks = assignedTasks.filter(t => t.status === 'done').length;
    const inProgressTasks = assignedTasks.filter(t => t.status === 'in_progress').length;
    const todoTasks = assignedTasks.filter(t => t.status === 'todo' || t.status === 'backlog').length;

    return {
      id: u.id,
      name,
      email: u.email,
      avatar_url: u.avatar_url,
      role,
      job_title: jobTitle,
      department,
      status: u.status || 'active',
      last_seen_at: u.last_seen_at,
      created_at: u.created_at,
      metrics: {
        totalTasks,
        completedTasks,
        inProgressTasks,
        todoTasks,
        completionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100
      }
    };
  });

  return c.json({ success: true, users: usersWithMetrics });
});

// User Invitations & Team Onboarding Endpoints (Must precede parameterized /api/users/:id)
app.post('/api/users/invite', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  if (!repo) return c.json({ error: 'DB not ready' }, 500);
  if (!user || user.id === 'usr_anonymous') {
    return c.json({ error: 'Unauthorized. Sign in as admin to invite teammates.' }, 401);
  }
  const inviterRole = getEffectiveUserRole(user);
  if (inviterRole !== 'super_admin' && inviterRole !== 'admin') {
    return c.json({ error: 'Forbidden: only administrators can invite teammates.' }, 403);
  }

  const body = await c.req.json().catch(() => ({}));
  const email = sanitizeString(body.email || '', 150).toLowerCase();
  const name = sanitizeString(body.name || '', 100);
  const role = ['super_admin', 'admin', 'member', 'guest'].includes(body.role) ? body.role : 'member';
  if ((role === 'super_admin' || role === 'admin') && inviterRole !== 'super_admin') {
    return c.json({ error: 'Forbidden: only a super administrator can invite administrators.' }, 403);
  }
  const workspaceId = sanitizeString(body.workspace_id || 'ws_main', 100);
  const jobTitle = sanitizeString(body.job_title || body.jobTitle || 'Team Member', 100);
  const department = sanitizeString(body.department || 'Operations', 100);

  if (!isValidEmail(email)) {
    return c.json({ error: 'Valid email address is required' }, 400);
  }

  // Pre-provision or check user
  let existing = await repo.getUserByEmail(email);
  if (!existing && name) {
    existing = await repo.createUser({
      name,
      email,
      role: role as any,
      job_title: jobTitle,
      department
    });
  }

  const token = await repo.createInvite(email, workspaceId, role === 'super_admin' || role === 'admin' ? 'admin' : 'writer');
  const domain = c.env.APP_DOMAIN || 'execution-os.example.com';
  const inviteUrl = `https://${domain}/#invite=${token}`;

  // Deliver invite email via native SMTP
  let emailSent = false;
  try {
    const mailRes = await sendInviteEmail(email, token, role, user.name || 'Founder', c.env);
    emailSent = mailRes.success;
  } catch (err) {
    console.warn('Invite email delivery notice:', err);
  }

  return c.json({
    success: true,
    token,
    inviteUrl,
    email,
    role,
    emailSent,
    message: `Invitation sent successfully to ${email}`
  });
});

app.get('/api/users/invites', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  if (!repo) return c.json({ invites: [] });
  if (!user || user.id === 'usr_anonymous') {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  if (!['super_admin', 'admin'].includes(getEffectiveUserRole(user))) {
    return c.json({ error: 'Forbidden: only administrators can view pending invitations.' }, 403);
  }

  const invites = await repo.listPendingInvites();
  return c.json({ success: true, invites });
});

app.delete('/api/users/invites/:token', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const token = sanitizeString(c.req.param('token'), 100);
  if (!repo || !token) return c.json({ error: 'Invalid token' }, 400);
  if (!user || user.id === 'usr_anonymous') {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  if (!['super_admin', 'admin'].includes(getEffectiveUserRole(user))) {
    return c.json({ error: 'Forbidden: only administrators can revoke invitations.' }, 403);
  }

  await repo.revokeInvite(token);
  return c.json({ success: true, message: 'Invite revoked successfully' });
});

app.get('/api/users/:id', async (c) => {
  const repo = c.get('repo');
  const actor = c.get('user');
  const userId = sanitizeString(c.req.param('id'), 100);
  if (!repo || !userId) return c.json({ error: 'Invalid user ID' }, 400);
  if (!actor || actor.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  const user = await repo.getUserById(userId);
  if (!user) return c.json({ error: 'User not found' }, 404);

  const tasks = await repo.getTasks('ws_main').catch(() => []);
  const userTasks = tasks.filter(t => t.assignee_id === userId || (t.assignee_name && t.assignee_name.toLowerCase() === user.name.toLowerCase()));

  return c.json({
    success: true,
    user: {
      ...user,
      tasks: userTasks
    }
  });
});

app.post('/api/users', async (c) => {
  const repo = c.get('repo');
  const actor = c.get('user');
  if (!repo) return c.json({ error: 'DB not ready' }, 500);
  if (!actor || actor.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  const actorRole = getEffectiveUserRole(actor);
  const isSuperAdmin = actorRole === 'super_admin';
  const isAdmin = isSuperAdmin || actorRole === 'admin';

  if (!isAdmin) {
    return c.json({ error: 'Forbidden: Only administrators can create users.' }, 403);
  }

  const body = await c.req.json().catch(() => ({}));
  const name = sanitizeString(body.name || '', 100);
  const email = sanitizeString(body.email || '', 150).toLowerCase();
  const rawRole = body.role || 'member';
  const validRoles: UserRole[] = ['super_admin', 'admin', 'member', 'guest', 'ai_assistant', 'ai_agent'];
  const targetRole: UserRole = validRoles.includes(rawRole) ? rawRole : 'member';
  const jobTitle = sanitizeString(body.job_title || body.jobTitle || 'Team Member', 100);
  const department = sanitizeString(body.department || 'Operations', 100);

  if (!name || !isValidEmail(email)) {
    return c.json({ error: 'Valid name and email are required' }, 400);
  }

  // Privilege escalation guards
  if ((targetRole === 'super_admin' || targetRole === 'admin') && !isSuperAdmin) {
    return c.json({ error: 'Forbidden: Only super_admin can create admin or super_admin users.' }, 403);
  }

  const existingUser = await repo.getUserByEmail(email);
  if (existingUser) {
    return c.json({ error: 'A user with this email address already exists.' }, 409);
  }

  let passwordHash = undefined;
  if (body.password) {
    const policyError = validatePasswordPolicy(body.password);
    if (policyError) return c.json({ error: policyError }, 400);
    passwordHash = await hashPassword(body.password);
  }

  const user = await repo.createUser({
    name,
    email,
    password_hash: passwordHash,
    role: targetRole,
    job_title: jobTitle,
    department,
    avatar_url: body.avatarUrl || body.avatar_url
  });

  return c.json({ success: true, user });
});

app.patch('/api/users/:id', async (c) => {
  const repo = c.get('repo');
  const actor = c.get('user');
  const userId = sanitizeString(c.req.param('id'), 100);
  if (!repo || !userId) return c.json({ error: 'Invalid request' }, 400);
  if (!actor || actor.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  const targetUser = await repo.getUserById(userId);
  if (!targetUser) {
    return c.json({ error: 'User not found' }, 404);
  }

  const actorRole = getEffectiveUserRole(actor);
  const isSuperAdmin = actorRole === 'super_admin';
  const isAdmin = isSuperAdmin || actorRole === 'admin';
  const isSelf = (actor.id === userId);

  // 1. Cross-user editing authorization
  if (!isSelf && !isAdmin) {
    return c.json({ error: 'Forbidden: Only administrators can modify other users.' }, 403);
  }

  // 2. Admins cannot modify super_admin accounts
  if (!isSelf && targetUser.role === 'super_admin' && !isSuperAdmin) {
    return c.json({ error: 'Forbidden: Only super_admin can modify super_admin accounts.' }, 403);
  }

  const body = await c.req.json().catch(() => ({}));

  // 3. Role mutation checks
  if (body.role !== undefined && body.role !== targetUser.role) {
    if (isSelf && !isSuperAdmin) {
      return c.json({ error: 'Forbidden: Users cannot change their own role.' }, 403);
    }
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: Only administrators can modify user roles.' }, 403);
    }
    if (body.role === 'super_admin' && !isSuperAdmin) {
      return c.json({ error: 'Forbidden: Only super_admin can grant the super_admin role.' }, 403);
    }
    if (targetUser.role === 'super_admin' && !isSuperAdmin) {
      return c.json({ error: 'Forbidden: Only super_admin can modify a super_admin role.' }, 403);
    }
  }

  // 4. Status mutation checks
  if (body.status !== undefined && body.status !== targetUser.status && !isAdmin) {
    return c.json({ error: 'Forbidden: Only administrators can change account status.' }, 403);
  }

  // 5. Password reset checks
  if (body.password !== undefined && !isSelf && !isAdmin) {
    return c.json({ error: 'Forbidden: Only administrators can reset other users passwords.' }, 403);
  }

  const updates: any = {};
  if (body.name) updates.name = sanitizeString(body.name, 100);
  if (body.email && isValidEmail(body.email)) {
    const nextEmail = String(body.email).toLowerCase();
    if (nextEmail !== String(targetUser.email).toLowerCase()) {
      if (!isSuperAdmin && isReservedIdentityEmail(nextEmail)) {
        return c.json({ error: 'Forbidden: that email address is reserved.' }, 403);
      }
      const taken = await repo.getUserByEmail(nextEmail);
      if (taken && taken.id !== userId) {
        return c.json({ error: 'A user with this email address already exists.' }, 409);
      }
      updates.email = nextEmail;
    }
  }
  if (body.role && isAdmin) {
    const validRoles: UserRole[] = ['super_admin', 'admin', 'member', 'guest', 'ai_assistant', 'ai_agent'];
    if (validRoles.includes(body.role)) updates.role = body.role;
  }
  if (body.job_title || body.jobTitle) updates.job_title = sanitizeString(body.job_title || body.jobTitle, 100);
  if (body.department) updates.department = sanitizeString(body.department, 100);
  if (body.status && isAdmin && ['active', 'invited', 'suspended'].includes(body.status)) updates.status = body.status;
  if (body.avatar_url || body.avatarUrl) updates.avatar_url = body.avatar_url || body.avatarUrl;
  if (body.password) {
    const policyError = validatePasswordPolicy(body.password);
    if (policyError) return c.json({ error: policyError }, 400);
    updates.password_hash = await hashPassword(body.password);
  }

  const updatedUser = await repo.updateUser(userId, updates);
  // Credential or access changes end the target's other sessions right away.
  if (updates.password_hash || updates.status === 'suspended') {
    await repo.deleteSessionsForUser(userId, isSelf ? getRequestSessionToken(c) || undefined : undefined).catch(() => 0);
  }
  return c.json({ success: true, user: updatedUser });
});

app.delete('/api/users/:id', async (c) => {
  const repo = c.get('repo');
  const actor = c.get('user');
  const userId = sanitizeString(c.req.param('id'), 100);
  if (!repo || !userId) return c.json({ error: 'Invalid request' }, 400);
  if (!actor || actor.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  // Prevent deleting usr_founder
  if (userId === 'usr_founder') {
    return c.json({ error: 'Forbidden: Cannot delete founder account.' }, 403);
  }

  const targetUser = await repo.getUserById(userId);
  if (!targetUser) {
    return c.json({ error: 'User not found' }, 404);
  }

  const actorRole = getEffectiveUserRole(actor);
  const isSuperAdmin = actorRole === 'super_admin';
  const isSelf = (actor.id === userId);

  // Deleting a user requires caller to be super_admin or deleting own account
  if (!isSelf && !isSuperAdmin) {
    return c.json({ error: 'Forbidden: Only super_admin can delete other user accounts.' }, 403);
  }

  // Prevent deleting the last super_admin
  const targetAdminCfg = getAdminConfigForEmail(targetUser.email);
  const effectiveTargetRole = targetAdminCfg ? targetAdminCfg.role : targetUser.role;
  if (effectiveTargetRole === 'super_admin') {
    const allUsers = await repo.listAllUsers().catch(() => []);
    const superAdmins = allUsers.filter(u => {
      const cfg = getAdminConfigForEmail(u.email);
      return (cfg ? cfg.role : u.role) === 'super_admin';
    });
    if (superAdmins.length <= 1) {
      return c.json({ error: 'Forbidden: Cannot delete the last super_admin account.' }, 403);
    }
  }

  await repo.deleteUser(userId);
  return c.json({ success: true });
});

// Peek & Claim Invite Endpoints
app.get('/api/auth/invite/:token', async (c) => {
  const repo = c.get('repo');
  const token = sanitizeString(c.req.param('token'), 100);
  if (!repo || !token) return c.json({ error: 'Invalid invite' }, 400);

  const invite = await repo.peekInvite(token);
  if (!invite) return c.json({ error: 'Invite link is invalid or has expired' }, 404);

  const user = await repo.getUserByEmail(invite.email);

  return c.json({
    success: true,
    invite: {
      email: invite.email,
      workspaceId: invite.workspace_id,
      role: invite.role,
      expiresAt: invite.expires_at,
      existingUser: Boolean(user)
    }
  });
});

app.post('/api/auth/claim-invite', async (c) => {
  const repo = c.get('repo');
  if (!repo) return c.json({ error: 'DB not ready' }, 500);

  const body = await c.req.json().catch(() => ({}));
  const token = sanitizeString(body.token || '', 100);
  const name = sanitizeString(body.name || '', 100);
  const password = typeof body.password === 'string' ? body.password : '';
  const jobTitle = sanitizeString(body.job_title || body.jobTitle || 'Team Member', 100);
  const department = sanitizeString(body.department || 'Operations', 100);

  if (!token) return c.json({ error: 'Invite token is required' }, 400);
  if (password) {
    // Validate before consuming the one-time token so a weak password does not burn the invitation.
    const earlyPolicyError = validatePasswordPolicy(password);
    if (earlyPolicyError) return c.json({ error: earlyPolicyError }, 400);
  }

  const invite = await repo.validateInvite(token);
  if (!invite) return c.json({ error: 'This invitation is invalid, already used, or expired.' }, 400);

  let user = await repo.getUserByEmail(invite.email);
  let passwordHash = undefined;
  if (password) {
    const policyError = validatePasswordPolicy(password);
    if (policyError) return c.json({ error: policyError }, 400);
    passwordHash = await hashPassword(password);
  }

  if (user) {
    const updates: any = {};
    if (name) updates.name = name;
    if (passwordHash) updates.password_hash = passwordHash;
    if (jobTitle) updates.job_title = jobTitle;
    if (department) updates.department = department;
    user = await repo.updateUser(user.id, updates) || user;
  } else {
    user = await repo.createUser({
      name: name || invite.email.split('@')[0],
      email: invite.email,
      password_hash: passwordHash,
      role: invite.role === 'admin' ? 'admin' : 'member',
      job_title: jobTitle,
      department
    });
  }

  // Ensure workspace membership
  await repo.addWorkspaceMember(invite.workspace_id || 'ws_main', user.id, invite.role);

  // Generate session
  if (user.status === 'suspended') {
    return c.json({ error: 'This account has been suspended. Contact an administrator.', suspended: true }, 403);
  }

  const sessionToken = await repo.createSession(user.id);
  c.header('Set-Cookie', sessionCookie(c, sessionToken));

  return c.json({ success: true, token: sessionToken, user: publicUser(user) });
});

// Workspace Membership Endpoints
app.get('/api/workspaces/:workspaceId/members', async (c) => {
  const repo = c.get('repo');
  const actor = c.get('user');
  const wsId = sanitizeString(c.req.param('workspaceId'), 100) || 'ws_main';
  if (!repo) return c.json({ members: [] });
  if (!actor || actor.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  const members = await repo.getWorkspaceMembers(wsId);
  return c.json({ success: true, members });
});

app.post('/api/workspaces/:workspaceId/members', async (c) => {
  const repo = c.get('repo');
  const actor = c.get('user');
  const wsId = sanitizeString(c.req.param('workspaceId'), 100) || 'ws_main';
  if (!repo) return c.json({ error: 'DB not ready' }, 500);
  if (!actor || actor.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  const body = await c.req.json().catch(() => ({}));
  const userId = sanitizeString(body.user_id || body.userId || '', 100);
  const rawRole = body.role || 'writer';
  const validRoles: WorkspaceRole[] = ['owner', 'admin', 'writer', 'reader'];
  if (!validRoles.includes(rawRole as WorkspaceRole)) {
    return c.json({ error: 'Invalid workspace role' }, 400);
  }
  const role = rawRole as WorkspaceRole;

  if (!userId) return c.json({ error: 'User ID required' }, 400);

  const actorRole = getEffectiveUserRole(actor);
  const isSuperAdmin = actorRole === 'super_admin';
  const existingMembers = await repo.getWorkspaceMembers(wsId);
  const callerMember = existingMembers.find(m => m.user_id === actor.id);
  const callerWsRole = callerMember ? callerMember.role : await repo.getWorkspaceMemberRole(wsId, actor.id);
  const isWsAdminOrOwner = callerWsRole === 'owner' || callerWsRole === 'admin';
  const ws = await repo.getWorkspaceById(wsId);
  const isWsOwner = ws?.owner_id === actor.id;
  const isInitialMember = existingMembers.length === 0;
  const isSelf = (userId === actor.id);

  // Authorization check
  const isAuthorized = (
    isSuperAdmin ||
    isWsAdminOrOwner ||
    isWsOwner ||
    isInitialMember ||
    (isSelf && (role === 'writer' || role === 'reader'))
  );

  if (!isAuthorized) {
    return c.json({ error: 'Forbidden: Only workspace admins or owners can add members.' }, 403);
  }

  // Non-owner, non-super_admin cannot assign the 'owner' role
  if (role === 'owner' && !isSuperAdmin && callerWsRole !== 'owner' && !isWsOwner && !isInitialMember) {
    return c.json({ error: 'Forbidden: Only workspace owners or super_admin can assign the owner role.' }, 403);
  }

  await repo.addWorkspaceMember(wsId, userId, role);
  return c.json({ success: true, message: `User ${userId} added to workspace ${wsId} as ${role}` });
});

app.delete('/api/workspaces/:workspaceId/members/:userId', async (c) => {
  const repo = c.get('repo');
  const actor = c.get('user');
  const wsId = sanitizeString(c.req.param('workspaceId'), 100);
  const userId = sanitizeString(c.req.param('userId'), 100);
  if (!repo || !wsId || !userId) return c.json({ error: 'Invalid parameters' }, 400);
  if (!actor || actor.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  const existingMembers = await repo.getWorkspaceMembers(wsId);
  const targetMember = existingMembers.find(m => m.user_id === userId);
  const targetWsRole = targetMember ? targetMember.role : await repo.getWorkspaceMemberRole(wsId, userId);
  if (!targetWsRole) {
    return c.json({ error: 'Member not found in workspace' }, 404);
  }

  const actorRole = getEffectiveUserRole(actor);
  const isSuperAdmin = actorRole === 'super_admin';
  const callerMember = existingMembers.find(m => m.user_id === actor.id);
  const callerWsRole = callerMember ? callerMember.role : await repo.getWorkspaceMemberRole(wsId, actor.id);
  const isWsAdminOrOwner = callerWsRole === 'owner' || callerWsRole === 'admin';
  const ws = await repo.getWorkspaceById(wsId);
  const isWsOwner = ws?.owner_id === actor.id;
  const isSelf = (actor.id === userId);

  const isAuthorized = isSelf || isSuperAdmin || isWsAdminOrOwner || isWsOwner;
  if (!isAuthorized) {
    return c.json({ error: 'Forbidden: Only workspace admins or owners can remove members.' }, 403);
  }

  // Admins cannot remove workspace owners
  if (targetWsRole === 'owner' && !isSelf && !isSuperAdmin && callerWsRole !== 'owner' && !isWsOwner) {
    return c.json({ error: 'Forbidden: Admins cannot remove workspace owners.' }, 403);
  }

  await repo.removeWorkspaceMember(wsId, userId);
  return c.json({ success: true, message: `User ${userId} removed from workspace ${wsId}` });
});

// WebSocket Live Sync routing -> Durable Object
app.all('/api/ws', async (c) => {
  const workspaceId = sanitizeString(c.req.query('workspace'), 100) || 'ws_main';
  return forwardToSyncDO(c, workspaceId);
});

app.all('/socket.io', async (c) => {
  const workspaceId = sanitizeString(c.req.query('spaceId') || c.req.query('workspaceId'), 100) || 'default';
  return forwardToSyncDO(c, workspaceId);
});

app.all('/socket.io/*', async (c) => {
  const workspaceId = sanitizeString(c.req.query('spaceId') || c.req.query('workspaceId'), 100) || 'default';
  return forwardToSyncDO(c, workspaceId);
});

app.all('/sync/:workspaceId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  return forwardToSyncDO(c, workspaceId);
});

async function forwardToSyncDO(c: any, workspaceId: string): Promise<Response> {
  const env = c.env as Env;
  const user = c.get('user') as UserSession | undefined;

  if (!env.WORKSPACE_SYNC) {
    return c.text('WORKSPACE_SYNC Durable Object not bound', 500);
  }

  const safeWsId = (workspaceId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 100) || 'default';

  try {
    // Get or create unique Durable Object isolate for this workspace
    const doId = env.WORKSPACE_SYNC.idFromName(safeWsId);
    const stub = env.WORKSPACE_SYNC.get(doId);

    // Clone headers and attach verified user info
    const newHeaders = new Headers(c.req.raw.headers);
    if (user) {
      newHeaders.set('x-user-id', sanitizeHeaderValue(user.id));
      newHeaders.set('x-user-name', sanitizeHeaderValue(user.name));
      newHeaders.set('x-user-email', sanitizeHeaderValue(user.email));
    }

    const req = new Request(c.req.raw.url, {
      method: c.req.raw.method,
      headers: newHeaders,
      body: c.req.raw.body,
    });

    return (await stub.fetch(req as any)) as any;
  } catch (err: any) {
    console.error('Failed to forward request to Durable Object isolate:', err);
    return c.text(`Durable Object communication error: ${err?.message || 'Unavailable'}`, 502);
  }
}

// GraphQL Endpoint (Minimal AFFiNE contract)
app.post('/graphql', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ errors: [{ message: 'Invalid JSON request body' }] }, 400);
  }

  const repo = c.get('repo');
  const user = c.get('user');
  const env = c.env;

  const result = await handleGraphQLRequest(body, {
    user,
    repo,
    env,
  });

  return c.json(result);
});

// Workspaces API
app.get('/api/workspaces', async (c) => {
  const repo = new DbRepo(c.env.DB);
  await repo.ensureSchema();
  await repo.ensureWorkspace('default', 'usr_founder_vollko', 'Engineering & Architecture');
  const user = c.get('user') || { id: 'usr_founder_vollko' };
  const workspaces = await repo.getUserWorkspaces(user.id);
  return c.json({ workspaces });
});

app.post('/api/workspaces', async (c) => {
  const repo = new DbRepo(c.env.DB);
  await repo.ensureSchema();

  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const user = c.get('user') || { id: 'usr_founder_vollko' };
  const wsId = typeof safeBody.id === 'string' && safeBody.id
    ? sanitizeString(safeBody.id.replace(/[^a-zA-Z0-9_\-]/g, ''), 100) || `ws_${Date.now()}`
    : `ws_${Date.now()}`;
  const wsName = typeof safeBody.name === 'string' && safeBody.name
    ? sanitizeString(safeBody.name, 200) || 'New Workspace'
    : 'New Workspace';

  const ws = await repo.createWorkspace(
    wsId,
    wsName,
    user.id,
    false,
    false
  );
  return c.json({ workspace: ws });
});

app.delete('/api/workspaces/:id', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  if (!repo) return c.json({ error: 'DB not ready' }, 500);
  if (!user || user.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required' }, 401);
  }
  const wsId = sanitizeString(c.req.param('id'), 100);
  if (!wsId) return c.json({ error: 'Workspace id required' }, 400);
  if (wsId === 'ws_main' || wsId === 'default') {
    return c.json({ error: 'The main workspace cannot be deleted' }, 400);
  }
  const deleted = await repo.deleteWorkspace(wsId, user.id);
  if (!deleted) {
    return c.json({ error: 'Workspace not found or only the owner can delete it' }, 404);
  }
  return c.json({ success: true });
});

// Sub-routers for Blobs (R2), Tasks (D1 PM) and MCP (AI Model Context Protocol)
app.route('/api/workspaces', blobRouter);
app.route('/api/workspaces', taskRouter);
app.route('/api/workspaces', visionRouter);
app.route('/api/workspaces', scorecardRouter);
app.route('/api/workspaces', rocksRouter);
app.route('/api/workspaces', meetingsRouter);
app.route('/api/calendar', calendarRouter);
app.route('/api/feedback', feedbackRouter);
app.route('/api/workspaces', orgRouter);
app.route('/api/org', orgRouter);
app.route('/mcp', mcpRouter);


// AFFiNE AI Copilot Endpoint
app.post('/api/ai/copilot', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const prompt = typeof safeBody.prompt === 'string' ? sanitizeString(safeBody.prompt, 10000) : '';
  const action = typeof safeBody.action === 'string' ? sanitizeString(safeBody.action, 100) : '';
  const contextText = typeof safeBody.contextText === 'string' ? sanitizeString(safeBody.contextText, 50000) : '';

  if (action === 'brainstorm_tasks') {
    const tasks = [
      { title: 'Scaffold Edge Worker Routing', priority: 'urgent', due_date: '2026-08-22', estimate_hours: 4 },
      { title: 'Implement Yjs CRDT Durable Object Hibernation', priority: 'high', due_date: '2026-08-25', estimate_hours: 6 },
      { title: 'Build Malleable Gantt Timeline View', priority: 'medium', due_date: '2026-08-27', estimate_hours: 5 },
      { title: 'Add Zero-Trust Cloudflare Access Verification', priority: 'high', due_date: '2026-08-29', estimate_hours: 3 },
      { title: 'Verify R2 Blob Zero-Egress Storage', priority: 'medium', due_date: '2026-08-30', estimate_hours: 2 },
    ];
    return c.json({ success: true, tasks, reply: `Generated ${tasks.length} sprint milestones based on: "${prompt || 'project spec'}".` });
  }

  if (action === 'generate_doc') {
    const content = `## Executive Summary\n${prompt || 'Architecture overview for edge execution.'}\n\n## Technical Invariants\n- **Cloudflare Isolates**: Instant cold starts under 5ms.\n- **Durable Objects**: Real-time Yjs CRDT rooms with WebSocket Hibernation.\n- **Serverless D1 SQLite**: Structured relational queries.\n\n## Action Items\n- [ ] Deploy isolate workers\n- [ ] Connect WebSocket sync\n- [ ] Run full automated test suite`;
    return c.json({ success: true, title: prompt ? `RFC: ${prompt}` : 'AI Generated Specification', content });
  }

  if (action === 'whiteboard_cluster') {
    const nodes = [
      { type: 'shape', shapeType: 'shape-frame', x: 100, y: 100, width: 440, height: 280, label: 'Cloudflare Edge Cluster' },
      { type: 'shape', shapeType: 'shape-rect', x: 140, y: 160, width: 160, height: 70, label: 'Edge Worker Isolate' },
      { type: 'shape', shapeType: 'shape-circle', x: 340, y: 160, width: 80, height: 80, label: 'D1 DB' },
      { type: 'note', color: 'yellow', x: 600, y: 140, title: 'AI Copilot Note', body: prompt || 'Real-time collaborative sprint architecture generated automatically.' },
      { type: 'note', color: 'mint', x: 600, y: 320, title: 'Latency Metric', body: 'Sub-50ms roundtrip latency on edge isolates.' },
    ];
    return c.json({ success: true, nodes, reply: 'Whiteboard architecture cluster generated!' });
  }

  return c.json({
    success: true,
    reply: `AI Copilot: Analyzed context (${contextText.length} chars). Recommended next step: implement task breakdown and verify edge isolate performance.`,
  });
});

// Static Assets Handler (Serves public/index.html, public/css/style.css, public/js/* with SPA fallback, caching policies and ETag validation)
app.get('*', async (c) => {
  const url = new URL(c.req.raw.url);
  const path = url.pathname;
  const isStaticAsset =
    path.startsWith('/css/') ||
    path.startsWith('/js/') ||
    path.startsWith('/public/') ||
    path === '/favicon.svg' ||
    path.endsWith('.css') ||
    path.endsWith('.js') ||
    path.endsWith('.svg') ||
    path.endsWith('.png') ||
    path.endsWith('.ico') ||
    path.endsWith('.woff2');

  if (c.env.ASSETS) {
    const res = await c.env.ASSETS.fetch(c.req.raw as any);
    if (res.status !== 404) {
      const headers = new Headers(res.headers as any);
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('X-Frame-Options', 'DENY');
      headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      if (isStaticAsset) {
        headers.set('cache-control', 'public, max-age=300, must-revalidate');
      } else {
        headers.set('cache-control', 'no-cache, must-revalidate');
      }

      // Check ETag validation
      const etag = headers.get('etag');
      const ifNoneMatch = c.req.header('if-none-match');
      if (etag && ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === '*')) {
        return new Response(null, { status: 304, headers: headers as any });
      }

      return new Response(res.body as any, {
        status: res.status,
        statusText: res.statusText,
        headers: headers as any,
      });
    }

    // Fallback to index.html for client-side routing
    const indexReq = new Request(new URL('/', c.req.raw.url).toString(), c.req.raw as any);
    const indexRes = await c.env.ASSETS.fetch(indexReq as any);
    const headers = new Headers(indexRes.headers as any);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('cache-control', 'no-cache, must-revalidate');

    const etag = headers.get('etag');
    const ifNoneMatch = c.req.header('if-none-match');
    if (etag && ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === '*')) {
      return new Response(null, { status: 304, headers: headers as any });
    }

    return new Response(indexRes.body as any, {
      status: indexRes.status,
      statusText: indexRes.statusText,
      headers: headers as any,
    });
  }

  // Fallback when ASSETS binding is not present (e.g. testing environments)
  if (isStaticAsset) {
    const etag = `"static-${path.replace(/[^a-zA-Z0-9_\-\.]/g, '')}"`;
    const headers = new Headers({
      'Content-Type': path.endsWith('.css')
        ? 'text/css'
        : path.endsWith('.js')
          ? 'application/javascript'
          : path.endsWith('.svg')
            ? 'image/svg+xml'
            : 'application/octet-stream',
      'Cache-Control': 'public, max-age=300, must-revalidate',
      'ETag': etag,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });

    const ifNoneMatch = c.req.header('if-none-match');
    if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === '*')) {
      return new Response(null, { status: 304, headers });
    }

    return new Response('/* static asset */', { status: 200, headers });
  }

  const fallbackHeaders = new Headers({
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  return new Response('PMTool Cloudflare Worker Active', { status: 200, headers: fallbackHeaders });
});

export default app;

