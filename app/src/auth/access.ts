import type { Context } from 'hono';
import type { Env, UserSession } from '../types';
import type { DbRepo } from '../db/repo';
import { sanitizeHeaderValue, sanitizeString, isValidEmail, cleanPrototypes } from '../utils/security';

export interface AccessPayload {
  email: string;
  sub: string;
  name?: string;
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
}

/**
 * Constant-time string equality check to prevent timing attacks.
 */
function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * Robust, UTF-8 safe base64url decoder with bounds and error shields.
 */
function decodeBase64Url(str: string): string {
  if (typeof str !== 'string' || str.length > 65536) {
    throw new Error('Invalid base64 payload size');
  }
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Generates a deterministic, URL-safe 8-char identifier hash from email.
 */
export function hashString(str: string): string {
  if (typeof str !== 'string' || !str) return '00000000';
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36).padStart(8, '0');
}

/**
 * Designated Organization Super Admins Whitelist (Founders)
 */
export const ADMIN_USERS_CONFIG: Record<string, { id?: string; name: string; role: 'super_admin'; jobTitle: string; department: string }> = {
  'founder@example.com': {
    id: 'usr_founder_demo',
    name: 'Vlad',
    role: 'super_admin',
    jobTitle: 'Founder',
    department: 'Founders'
  },
  'cofounder@example.com': {
    id: 'usr_cofounder_demo',
    name: 'Alice',
    role: 'super_admin',
    jobTitle: 'Founder',
    department: 'Founders'
  },
  'founder@vollko.example': {
    id: 'usr_founder_vollko',
    name: 'Vlad',
    role: 'super_admin',
    jobTitle: 'Founder',
    department: 'Founders'
  },
  'cofounder@vollko.example': {
    id: 'usr_cofounder_vollko',
    name: 'Alice',
    role: 'super_admin',
    jobTitle: 'Founder',
    department: 'Founders'
  }
};

export function getAdminConfigForEmail(email?: string | null) {
  if (!email || typeof email !== 'string') return null;
  const clean = email.trim().toLowerCase();
  return ADMIN_USERS_CONFIG[clean] || null;
}

/**
 * Designated First-Class AI Agents Whitelist
 */
export const AGENT_USERS_CONFIG: Record<string, { id: string; name: string; role: 'ai_agent'; jobTitle: string; department: string }> = {
  'antigravity@agent.vollko.example': {
    id: 'usr_agent_antigravity',
    name: 'Antigravity AI',
    role: 'ai_agent',
    jobTitle: 'Autonomous Engineering Agent',
    department: 'AI & Autonomous Systems'
  },
  'hermes@agent.vollko.example': {
    id: 'usr_agent_hermes',
    name: 'Hermes AI',
    role: 'ai_agent',
    jobTitle: 'Serverless AI Agent',
    department: 'AI & Autonomous Systems'
  },
  'hermes@agent.pmtool': {
    id: 'usr_agent_hermes',
    name: 'Hermes AI',
    role: 'ai_agent',
    jobTitle: 'Serverless AI Agent',
    department: 'AI & Autonomous Systems'
  }
};

export function getAgentConfigForEmail(email?: string | null) {
  if (!email || typeof email !== 'string') return null;
  const clean = email.trim().toLowerCase();
  return AGENT_USERS_CONFIG[clean] || null;
}

interface JwksCacheEntry {
  keys: Array<{ kid?: string;[k: string]: any }>;
  fetchedAt: number;
}

const jwksCache = new Map<string, JwksCacheEntry>();
const JWKS_TTL_MS = 10 * 60 * 1000;

function decodeBase64UrlToBytes(str: string): Uint8Array {
  if (typeof str !== 'string' || str.length > 65536) {
    throw new Error('Invalid base64 payload size');
  }
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verifies an RS256 Cloudflare Access JWT signature against the team's JWKS certs.
 * Only used in strict production (CF_ACCESS_AUD configured). Returns true when the
 * signature is valid; false when certs cannot be loaded or verification fails.
 */
async function verifyCfAccessSignature(token: string, teamName: string): Promise<boolean> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    let header: any;
    try {
      header = JSON.parse(decodeBase64Url(parts[0]));
    } catch {
      return false;
    }
    if (header?.alg !== 'RS256' || !header?.kid) return false;

    const certsUrl = `https://${teamName}.cloudflareaccess.com/cdn-cgi/access/certs`;
    let entry = jwksCache.get(certsUrl);
    if (!entry || Date.now() - entry.fetchedAt > JWKS_TTL_MS) {
      const res = await fetch(certsUrl);
      if (!res.ok) return false;
      const jwks: any = await res.json();
      if (!jwks || !Array.isArray(jwks.keys)) return false;
      entry = { keys: jwks.keys, fetchedAt: Date.now() };
      jwksCache.set(certsUrl, entry);
    }

    const jwk = entry.keys.find(k => k.kid === header.kid) || entry.keys[0];
    if (!jwk) return false;

    const key = await crypto.subtle.importKey(
      'jwk',
      jwk as any,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const encoder = new TextEncoder();
    const data = encoder.encode(`${parts[0]}.${parts[1]}`);
    const signature = decodeBase64UrlToBytes(parts[2]);
    // TS DOM lib types BufferSource loosely; copy into a fresh ArrayBuffer view
    const sigCopy = new Uint8Array(signature);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sigCopy, data);
  } catch {
    return false;
  }
}

/**
 * Parses and verifies Cloudflare Access Zero Trust identity.
 * Validates JWT claims (exp, nbf, aud, iss) and enforces edge isolation invariants.
 * In development / offline testing, provides a sensible fallback dev user.
 */
export async function resolveAccessUser(c: Context<any>): Promise<UserSession> {
  const req = c.req;
  const env: Env = c.env || {};
  const repo: DbRepo | undefined = c.get('repo');
  const isProduction = env.ENVIRONMENT === 'production' && Boolean(env.CF_ACCESS_AUD);

  // 0. Check for Local Session Token (Bearer or pmtool_session cookie)
  const authHeader = req.header('authorization') || '';
  const cookieHeader = req.header('cookie') || '';
  const customSessionHeader = req.header('x-session-token');
  
  let sessionToken = '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    sessionToken = authHeader.substring(7).trim();
  } else if (customSessionHeader) {
    sessionToken = customSessionHeader.trim();
  } else if (cookieHeader) {
    const sessionCookie = cookieHeader
      .split(';')
      .map(s => s.trim())
      .find(s => s.startsWith('pmtool_session='));
    if (sessionCookie) {
      sessionToken = sessionCookie.split('=')[1];
    }
  }

  if (sessionToken && repo) {
    try {
      const user = await repo.validateSession(sessionToken);
      if (user) {
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          avatarUrl: user.avatar_url || `https://avatar.vercel.sh/${encodeURIComponent(user.email)}`,
          role: user.role,
          jobTitle: user.job_title || 'Team Member',
          department: user.department || 'Operations',
          authProvider: 'session-token'
        };
      }
    } catch (e) {
      console.warn('Session token validation error:', e);
    }
  }

  // 0.5. Check for PMTOOL API Key or Agent Secret (for Hermes AI, Antigravity AI, and automation agents)
  const apiKeyHeader = req.header('x-api-key') || req.header('x-pmtool-api-key') || (sessionToken && (sessionToken.startsWith('pmk_') || sessionToken.startsWith('sk_')) ? sessionToken : '');
  const configuredApiKey = env.PMTOOL_API_KEY || env.API_KEY;
  if (apiKeyHeader && configuredApiKey && constantTimeEqual(apiKeyHeader, configuredApiKey)) {
    const rawAgentId = req.header('x-agent-id');
    const cleanAgentId = rawAgentId ? sanitizeString(rawAgentId, 100) : null;
    const rawAgentName = req.header('x-agent-name') || req.header('x-user-name');
    const rawAgentEmail = req.header('x-agent-email') || req.header('x-user-email');

    let agentCfg: { id: string; name: string; role: 'ai_agent'; jobTitle: string; department: string } | null = null;
    if (rawAgentEmail) agentCfg = getAgentConfigForEmail(rawAgentEmail);
    if (!agentCfg && cleanAgentId) {
      agentCfg = Object.values(AGENT_USERS_CONFIG).find(cfg => cfg.id === cleanAgentId) || null;
    }
    if (!agentCfg && rawAgentName) {
      const lower = rawAgentName.toLowerCase();
      if (lower.includes('antigravity')) agentCfg = AGENT_USERS_CONFIG['antigravity@agent.vollko.example'];
      else if (lower.includes('hermes')) agentCfg = AGENT_USERS_CONFIG['hermes@agent.vollko.example'];
    }

    const effectiveId = cleanAgentId || agentCfg?.id || (rawAgentEmail ? `usr_${hashString(rawAgentEmail)}` : 'usr_agent_hermes');
    const effectiveName = sanitizeHeaderValue(rawAgentName || agentCfg?.name || 'Hermes AI', 100);
    const effectiveEmail = sanitizeHeaderValue(rawAgentEmail || (agentCfg ? Object.keys(AGENT_USERS_CONFIG).find(k => AGENT_USERS_CONFIG[k] === agentCfg) : null) || 'hermes@agent.vollko.example', 100);
    const isAi = effectiveId.includes('agent') || effectiveName.includes('AI') || effectiveEmail.includes('@agent.');

    return {
      id: effectiveId,
      email: effectiveEmail,
      name: effectiveName,
      role: isAi ? 'ai_agent' : 'super_admin',
      jobTitle: agentCfg?.jobTitle || (isAi ? 'Autonomous Engineering Agent' : 'Serverless AI Agent'),
      department: agentCfg?.department || 'AI & Autonomous Systems',
      avatarUrl: `https://avatar.vercel.sh/${encodeURIComponent(effectiveEmail)}`,
      isAi: isAi,
      authProvider: 'api-key'
    };
  }

  // 1. Check Cloudflare Access Header or Cookie
  const jwtHeader = req.header('cf-access-jwt-assertion');
  const userEmailHeader = req.header('cf-access-authenticated-user-email');
  const authCookie = cookieHeader
    .split(';')
    .map(s => s.trim())
    .find(s => s.startsWith('CF_Authorization='))
    ?.split('=')[1];

  const token = jwtHeader || authCookie;

  if (token && typeof token === 'string' && token.length <= 16384) {
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payloadStr = decodeBase64Url(parts[1]);
        const rawPayload = JSON.parse(payloadStr);
        if (rawPayload && typeof rawPayload === 'object') {
          const payload: AccessPayload = cleanPrototypes(rawPayload);

          // Verify claims
          const nowSec = Math.floor(Date.now() / 1000);

          // 1. Expiration check (with 60s clock skew tolerance)
          if (payload.exp && typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
            if (payload.exp + 60 < nowSec) {
              console.warn('Cloudflare Access JWT assertion has expired');
              throw new Error('Expired JWT');
            }
          }

          // 2. Not-before check (with 60s clock skew tolerance)
          if (payload.nbf && typeof payload.nbf === 'number' && Number.isFinite(payload.nbf)) {
            if (payload.nbf - 60 > nowSec) {
              console.warn('Cloudflare Access JWT assertion is not yet valid');
              throw new Error('Not yet valid JWT');
            }
          }

          // 3. Audience check (if configured in environment)
          if (env.CF_ACCESS_AUD) {
            const audList = Array.isArray(payload.aud)
              ? payload.aud
              : payload.aud
                ? [payload.aud]
                : [];
            const audMatches = audList.some(aud => typeof aud === 'string' && constantTimeEqual(aud, env.CF_ACCESS_AUD!));
            if (!audMatches) {
              console.warn('Cloudflare Access JWT audience mismatch');
              throw new Error('Audience mismatch');
            }
          }

          // 4. Issuer check (if configured in environment)
          const teamName = sanitizeHeaderValue(env.CF_ACCESS_TEAM_NAME || env.CF_ACCESS_TEAM);
          if (teamName && payload.iss && typeof payload.iss === 'string') {
            const expectedIssuer = `https://${teamName}.cloudflareaccess.com`;
            if (!payload.iss.startsWith(expectedIssuer)) {
              console.warn('Cloudflare Access JWT issuer mismatch');
              throw new Error('Issuer mismatch');
            }
          }

          // 5. Signature verification in strict production (CF_ACCESS_AUD configured).
          //    A forged payload with valid-looking claims must not authenticate.
          if (env.CF_ACCESS_AUD) {
            const strictTeam = sanitizeHeaderValue(env.CF_ACCESS_TEAM_NAME || env.CF_ACCESS_TEAM);
            if (!strictTeam) {
              console.warn('Strict production requires CF_ACCESS_TEAM_NAME for JWT signature verification');
              throw new Error('JWT team misconfigured');
            }
            const signatureValid = await verifyCfAccessSignature(token, strictTeam);
            if (!signatureValid) {
              console.warn('Cloudflare Access JWT signature verification failed');
              throw new Error('Invalid JWT signature');
            }
          }

          if (payload.email && typeof payload.email === 'string') {
            const rawEmail = sanitizeHeaderValue(payload.email).toLowerCase();
            const cleanEmail = isValidEmail(rawEmail) ? rawEmail : 'authenticated@cloudflare.access';

            // In production, ensure userEmailHeader (if provided) matches the verified JWT email
            if (isProduction && userEmailHeader) {
              const cleanHeaderEmail = sanitizeHeaderValue(userEmailHeader).toLowerCase();
              if (cleanHeaderEmail !== cleanEmail) {
                console.warn('Cloudflare Access email header does not match verified JWT email assertion');
                throw new Error('Email header mismatch with JWT');
              }
            }
            const adminCfg = getAdminConfigForEmail(cleanEmail);
            const agentCfg = getAgentConfigForEmail(cleanEmail);
            const rawName = payload.name ? sanitizeString(payload.name, 100) : cleanEmail.split('@')[0];
            let dbUser: any = null;
            if (repo) {
              try {
                dbUser = await repo.getUserByEmail(cleanEmail);
              } catch {}
            }
            const isAi = Boolean(agentCfg || dbUser?.role === 'ai_agent' || cleanEmail.includes('@agent.') || dbUser?.id?.startsWith('usr_agent_'));
            const effectiveRole = adminCfg?.role || agentCfg?.role || dbUser?.role || (isAi ? 'ai_agent' : 'member');
            const effectiveName = adminCfg?.name || agentCfg?.name || dbUser?.name || rawName || 'User';
            const effectiveJob = adminCfg?.jobTitle || agentCfg?.jobTitle || dbUser?.job_title || (isAi ? 'Autonomous Engineering Agent' : 'Team Member');
            const effectiveDept = adminCfg?.department || agentCfg?.department || dbUser?.department || (isAi ? 'AI & Autonomous Systems' : 'Operations');
            return {
              id: dbUser?.id || agentCfg?.id || adminCfg?.id || `usr_${hashString(cleanEmail)}`,
              email: cleanEmail,
              name: effectiveName,
              role: effectiveRole,
              jobTitle: effectiveJob,
              department: effectiveDept,
              avatarUrl: dbUser?.avatar_url || `https://avatar.vercel.sh/${encodeURIComponent(cleanEmail)}`,
              isAi: isAi,
              authProvider: 'cloudflare-access-sso'
            };
          }
        }
      }
    } catch (e) {
      console.warn('Failed to verify Cloudflare Access JWT:', e);
    }
  }

  // 2. Cloudflare Access authenticated email header (set by CF edge proxy)
  // In strict production (CF_ACCESS_AUD configured), raw headers cannot be trusted without a verified JWT assertion.
  if (userEmailHeader && typeof userEmailHeader === 'string') {
    if (isProduction) {
      console.warn('Rejected unverified cf-access-authenticated-user-email in production without valid JWT assertion');
    } else {
      const rawEmail = sanitizeHeaderValue(userEmailHeader).toLowerCase();
      const cleanEmail = isValidEmail(rawEmail) ? rawEmail : 'authenticated@cloudflare.access';
      const adminCfg = getAdminConfigForEmail(cleanEmail);
      const agentCfg = getAgentConfigForEmail(cleanEmail);
      const rawHeaderName = req.header('x-user-name');
      let dbUser: any = null;
      if (repo) {
        try {
          dbUser = await repo.getUserByEmail(cleanEmail);
        } catch {}
      }
      const isAi = Boolean(agentCfg || dbUser?.role === 'ai_agent' || cleanEmail.includes('@agent.') || dbUser?.id?.startsWith('usr_agent_'));
      const effectiveRole = adminCfg?.role || agentCfg?.role || dbUser?.role || (isAi ? 'ai_agent' : 'member');
      const effectiveName = adminCfg?.name || agentCfg?.name || dbUser?.name || (rawHeaderName ? sanitizeString(rawHeaderName, 100) : cleanEmail.split('@')[0]);
      const effectiveJob = adminCfg?.jobTitle || agentCfg?.jobTitle || dbUser?.job_title || (isAi ? 'Autonomous Engineering Agent' : 'Team Member');
      const effectiveDept = adminCfg?.department || agentCfg?.department || dbUser?.department || (isAi ? 'AI & Autonomous Systems' : 'Operations');
      return {
        id: dbUser?.id || agentCfg?.id || adminCfg?.id || `usr_${hashString(cleanEmail)}`,
        email: cleanEmail,
        name: effectiveName,
        role: effectiveRole,
        jobTitle: effectiveJob,
        department: effectiveDept,
        avatarUrl: dbUser?.avatar_url || `https://avatar.vercel.sh/${encodeURIComponent(cleanEmail)}`,
        isAi: isAi,
        authProvider: 'cloudflare-access-sso'
      };
    }
  }

  // 3. Local dev or explicit test headers (disallowed in strict production when CF_ACCESS_AUD is enforced)
  if (!isProduction) {
    // 3.1. Check for First-Class AI Agent Identity
    const agentIdHeader = req.header('x-agent-id');
    if (agentIdHeader) {
      const cleanAgentId = sanitizeString(agentIdHeader, 100);
      const agentName = sanitizeHeaderValue(req.header('x-agent-name') || req.header('x-user-name') || 'Antigravity AI', 100);
      const agentEmail = sanitizeHeaderValue(req.header('x-agent-email') || req.header('x-user-email') || `${cleanAgentId.replace(/^usr_|^agent_/, '')}@agent.vollko.example`, 100);
      let existingId: string | null = null;
      if (repo) {
        try {
          const dbUser = await repo.getUserById(cleanAgentId);
          if (dbUser) existingId = dbUser.id;
        } catch {}
      }
      return {
        id: existingId || cleanAgentId,
        email: agentEmail,
        name: agentName,
        role: 'ai_agent',
        jobTitle: 'Autonomous Engineering Agent',
        department: 'AI & Autonomous Systems',
        avatarUrl: `https://avatar.vercel.sh/${encodeURIComponent(agentEmail)}`,
        authProvider: 'agent-identity'
      };
    }

    // 3.2. Check for explicit x-user-id header (frequently used in integration tests)
    const headerUserId = req.header('x-user-id');
    if (headerUserId && headerUserId !== 'usr_anonymous' && headerUserId !== 'usr_anon') {
      const cleanUserId = sanitizeString(headerUserId, 100);
      let dbUser: any = null;
      if (repo) {
        try {
          dbUser = await repo.getUserById(cleanUserId);
        } catch {}
      }
      if (dbUser) {
        return {
          id: dbUser.id,
          email: dbUser.email,
          name: dbUser.name,
          role: dbUser.role,
          jobTitle: dbUser.job_title || 'Team Member',
          department: dbUser.department || 'Operations',
          avatarUrl: dbUser.avatar_url || `https://avatar.vercel.sh/${encodeURIComponent(dbUser.email)}`,
          authProvider: 'local-dev-id'
        };
      }
      // Check ADMIN_USERS_CONFIG for matching known ID
      const matchingAdmin = Object.entries(ADMIN_USERS_CONFIG).find(([_, cfg]) => cfg.id === cleanUserId);
      if (matchingAdmin) {
        const [admEmail, admCfg] = matchingAdmin;
        return {
          id: admCfg.id || cleanUserId,
          email: admEmail,
          name: admCfg.name,
          role: admCfg.role,
          jobTitle: admCfg.jobTitle,
          department: admCfg.department,
          avatarUrl: `https://avatar.vercel.sh/${encodeURIComponent(admEmail)}`,
          authProvider: 'local-dev-id'
        };
      }

      // Check AGENT_USERS_CONFIG for matching known agent ID
      const matchingAgent = Object.entries(AGENT_USERS_CONFIG).find(([_, cfg]) => cfg.id === cleanUserId);
      if (matchingAgent) {
        const [agEmail, agCfg] = matchingAgent;
        return {
          id: agCfg.id || cleanUserId,
          email: agEmail,
          name: agCfg.name,
          role: agCfg.role,
          jobTitle: agCfg.jobTitle,
          department: agCfg.department,
          avatarUrl: `https://avatar.vercel.sh/${encodeURIComponent(agEmail)}`,
          isAi: true,
          authProvider: 'local-dev-id'
        };
      }

      // Non-production test/dev fallback for any provided user ID
      const headerName = req.header('x-user-name');
      const fallbackName = headerName ? sanitizeString(headerName, 100) : cleanUserId.replace(/^usr_/, '').replace(/[._-]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      const fallbackEmail = `${cleanUserId.replace(/^usr_/, '')}@pmtool.local`;
      return {
        id: cleanUserId,
        email: fallbackEmail,
        name: fallbackName || 'Team Member',
        role: 'member',
        jobTitle: 'Team Member',
        department: 'Operations',
        avatarUrl: `https://avatar.vercel.sh/${encodeURIComponent(cleanUserId)}`,
        authProvider: 'local-dev-id'
      };
    }

    // 3.3. Check for x-user-email or x-affine-user-email
    const headerEmail = req.header('x-user-email') || req.header('x-affine-user-email');
    if (headerEmail) {
      const rawEmail = sanitizeHeaderValue(headerEmail).toLowerCase();
      const devEmail = isValidEmail(rawEmail) ? rawEmail : 'authenticated@dev.local';
      const adminCfg = getAdminConfigForEmail(devEmail);
      const agentCfg = getAgentConfigForEmail(devEmail);
      const headerName = req.header('x-user-name');
      let dbUser: any = null;
      if (repo) {
        try {
          dbUser = await repo.getUserByEmail(devEmail);
        } catch {}
      }
      const isAi = Boolean(agentCfg || dbUser?.role === 'ai_agent' || devEmail.includes('@agent.') || dbUser?.id?.startsWith('usr_agent_'));
      const effectiveRole = adminCfg?.role || agentCfg?.role || dbUser?.role || (isAi ? 'ai_agent' : 'member');
      const effectiveName = adminCfg?.name || agentCfg?.name || dbUser?.name || (headerName ? sanitizeString(headerName, 100) : devEmail.split('@')[0]);
      const effectiveJob = adminCfg?.jobTitle || agentCfg?.jobTitle || dbUser?.job_title || (isAi ? 'Autonomous Engineering Agent' : 'Engineering');
      const effectiveDept = adminCfg?.department || agentCfg?.department || dbUser?.department || (isAi ? 'AI & Autonomous Systems' : 'Operations');

      return {
        id: dbUser?.id || agentCfg?.id || adminCfg?.id || `usr_${hashString(devEmail)}`,
        email: devEmail,
        name: effectiveName,
        role: effectiveRole,
        jobTitle: effectiveJob,
        department: effectiveDept,
        avatarUrl: dbUser?.avatar_url || `https://avatar.vercel.sh/${encodeURIComponent(devEmail)}`,
        isAi: isAi,
        authProvider: 'local-dev'
      };
    }
  }

  // Fallback for unauthenticated access: Anonymous Guest
  return {
    id: 'usr_anonymous',
    email: 'anonymous@guest.pmtool',
    name: 'Anonymous Guest',
    avatarUrl: 'https://avatar.vercel.sh/anonymous',
    authProvider: 'anonymous'
  };
}
