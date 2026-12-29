import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';
import { DbRepo } from '../src/db/repo';
import { getSmtpConfig, sendEmail } from '../src/email/smtp';
import { hashPassword, verifyPassword, resetAuthThrottle } from '../src/utils/security';
import { ADMIN_USERS_CONFIG } from '../src/auth/access';

/**
 * Faithful D1 database test double that accurately routes
 * `SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?`
 * by both workspace_id and user_id (avoiding the shadow bug in fake-d1 where
 * `from workspace_members` catches it first and returns the workspace owner).
 */
class AdversarialD1Database extends FakeD1Database {
  override prepare(sql: string) {
    const stmt = super.prepare(sql);
    const lower = sql.toLowerCase();
    if (lower.includes('select role from workspace_members')) {
      stmt.first = async <T = any>(col?: string): Promise<T | null> => {
        const [wsId, userId] = (stmt as any).boundArgs;
        const member = this._tables.workspaceMembers.get(`${wsId}:${userId}`);
        if (!member) return null;
        if (col) return (member as any)[col] ?? null;
        return { role: member.role } as T;
      };
      stmt.all = async <T = any>(): Promise<any> => {
        const [wsId, userId] = (stmt as any).boundArgs;
        const member = this._tables.workspaceMembers.get(`${wsId}:${userId}`);
        return {
          results: member ? [{ role: member.role }] : [],
          success: true,
          meta: { changes: 0 } as any,
        };
      };
    }
    return stmt;
  }
}

describe('Adversarial Verification Suite for M1 Defects (F01–F07)', () => {
  let env: Env;
  let fakeDb: AdversarialD1Database;
  let fakeR2: FakeR2Bucket;
  let repo: DbRepo;

  beforeEach(async () => {
    resetAuthThrottle();
    fakeDb = new AdversarialD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-M1-Adversarial',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
    repo = new DbRepo(env.DB);
    await repo.ensureSchema();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Cryptographic Key & JWT Helpers for RS256 Verification
  async function generateRsaKeyPair(): Promise<{
    publicKeyJwk: JsonWebKey;
    privateKey: CryptoKey;
  }> {
    const keyPair = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    );
    const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
    return { publicKeyJwk, privateKey: keyPair.privateKey };
  }

  async function signRs256Jwt(
    header: Record<string, any>,
    payload: Record<string, any>,
    privateKey: CryptoKey
  ): Promise<string> {
    const encHeader = btoa(JSON.stringify(header)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const encPayload = btoa(JSON.stringify(payload)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const data = new TextEncoder().encode(`${encHeader}.${encPayload}`);
    const sigBuffer = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, data);
    const sigBytes = new Uint8Array(sigBuffer);
    let binary = '';
    for (let i = 0; i < sigBytes.length; i++) {
      binary += String.fromCharCode(sigBytes[i]);
    }
    const encSig = btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    return `${encHeader}.${encPayload}.${encSig}`;
  }

  function makeUnsignedJwt(payload: Record<string, any>, headerExtra: Record<string, any> = {}): string {
    const header = { alg: 'RS256', typ: 'JWT', kid: 'fake-key', ...headerExtra };
    const encHeader = btoa(JSON.stringify(header)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const encPayload = btoa(JSON.stringify(payload)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const encSig = btoa('forged-signature').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    return `${encHeader}.${encPayload}.${encSig}`;
  }

  // =========================================================================
  // F01: CF Access Header Spoofing Bypass & Boundary Stress
  // =========================================================================
  describe('F01: Cloudflare Access Header Spoofing & Cryptographic JWT Boundary', () => {
    it('F01-ADV-1: In production mode with CF_ACCESS_AUD, rejects header-only spoofing without JWT', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_secure_corp_xyz',
      };

      // Attacker sends header claiming to be founder
      const req = new Request('http://localhost/api/auth/me', {
        headers: {
          'cf-access-authenticated-user-email': 'founder@example.com',
          'x-user-name': 'Spoofed Vlad',
        },
      });

      const res = await app.fetch(req as any, prodEnv);
      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data.authenticated).toBe(false);
      expect(data.user.id).toBe('usr_anonymous');
      expect(data.user.role).toBeUndefined();

      // Protected endpoint blocks with 401
      const protectedReq = new Request('http://localhost/api/workspaces/ws_main/members', {
        headers: {
          'cf-access-authenticated-user-email': 'founder@example.com',
        },
      });
      const protRes = await app.fetch(protectedReq as any, prodEnv);
      expect(protRes.status).toBe(401);
    });

    it('F01-ADV-2: In production mode, rejects empty or malformed cf-access-jwt-assertion tokens', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_secure_corp_xyz',
      };

      const malformedTokens = [
        '',
        'not-a-token',
        'singlepart',
        'part1.part2',
        'a.b.c.d',
        'invalid_base64!!!.invalid_payload!!!.invalid_sig!!!',
      ];

      for (const badToken of malformedTokens) {
        const req = new Request('http://localhost/api/auth/me', {
          headers: {
            'cf-access-jwt-assertion': badToken,
            'cf-access-authenticated-user-email': 'founder@example.com',
          },
        });
        const res = await app.fetch(req as any, prodEnv);
        const data = (await res.json()) as any;
        expect(data.authenticated).toBe(false);
        expect(data.user.id).toBe('usr_anonymous');
      }
    });

    it('F01-ADV-3: In production mode, rejects request when header email does not match verified JWT email assertion', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_secure_corp_xyz',
      };

      const token = makeUnsignedJwt({
        aud: ['aud_prod_secure_corp_xyz'],
        iss: 'https://testteam.cloudflareaccess.com',
        email: 'legit_employee@corp.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
        nbf: Math.floor(Date.now() / 1000) - 10,
      });

      // Attacker presents token for legit_employee@corp.com, but tries to elevate to founder email in header
      const tamperReq = new Request('http://localhost/api/auth/me', {
        headers: {
          'cf-access-jwt-assertion': token,
          'cf-access-authenticated-user-email': 'founder@example.com',
        },
      });

      const res = await app.fetch(tamperReq as any, prodEnv);
      const data = (await res.json()) as any;
      expect(data.authenticated).toBe(false);
      expect(data.user.id).toBe('usr_anonymous');
    });

    it('F01-ADV-4: In production with CF_ACCESS_AUD and CF_ACCESS_TEAM_NAME, verifies valid RS256 signature and authenticates', async () => {
      const teamName = 'vollkosecure';
      const aud = 'aud_prod_secure_corp_xyz';
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: aud,
        CF_ACCESS_TEAM_NAME: teamName,
      };

      // 1. Generate real RSA key pair
      const { publicKeyJwk, privateKey } = await generateRsaKeyPair();
      const kid = 'test-rsa-kid-001';
      (publicKeyJwk as any).kid = kid;

      // 2. Mock global fetch to return the JWKS certs for team
      const originalFetch = globalThis.fetch;
      const fetchMock = vi.fn(async (input: any, init?: any) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url === `https://${teamName}.cloudflareaccess.com/cdn-cgi/access/certs`) {
          return new Response(JSON.stringify({ keys: [publicKeyJwk] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return originalFetch(input, init);
      });
      globalThis.fetch = fetchMock as any;

      // 3. Create legitimately signed JWT
      const email = 'verified_employee@corp.com';
      const nowSec = Math.floor(Date.now() / 1000);
      const validJwt = await signRs256Jwt(
        { alg: 'RS256', typ: 'JWT', kid },
        {
          aud: [aud],
          iss: `https://${teamName}.cloudflareaccess.com`,
          email,
          exp: nowSec + 3600,
          nbf: nowSec - 10,
        },
        privateKey
      );

      const req = new Request('http://localhost/api/auth/me', {
        headers: {
          'cf-access-jwt-assertion': validJwt,
          'cf-access-authenticated-user-email': email,
        },
      });

      const res = await app.fetch(req as any, prodEnv);
      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data.authenticated).toBe(true);
      expect(data.user.email).toBe(email);
      expect(data.authProvider).toBe('cloudflare-access-sso');

      // 4. Test forged signature with tampered payload using same kid
      const forgedJwt = validJwt.substring(0, validJwt.lastIndexOf('.') + 1) + btoa('tampered_sig').replace(/=/g, '');
      const forgedReq = new Request('http://localhost/api/auth/me', {
        headers: {
          'cf-access-jwt-assertion': forgedJwt,
          'cf-access-authenticated-user-email': email,
        },
      });
      const forgedRes = await app.fetch(forgedReq as any, prodEnv);
      const forgedData = (await forgedRes.json()) as any;
      expect(forgedData.authenticated).toBe(false);
      expect(forgedData.user.id).toBe('usr_anonymous');
    });

    it('F01-ADV-5: Rejects JWT with expired timestamp, future nbf, or mismatched audience', async () => {
      const nowSec = Math.floor(Date.now() / 1000);

      // Expired token (>60s in past)
      const expiredToken = makeUnsignedJwt({
        aud: ['aud_test'],
        iss: 'https://testteam.cloudflareaccess.com',
        email: 'user@test.com',
        exp: nowSec - 120,
      });

      const resExp = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: { 'cf-access-jwt-assertion': expiredToken },
        }) as any,
        env
      );
      expect(((await resExp.json()) as any).authenticated).toBe(false);

      // Future nbf (>60s in future)
      const futureToken = makeUnsignedJwt({
        aud: ['aud_test'],
        iss: 'https://testteam.cloudflareaccess.com',
        email: 'user@test.com',
        nbf: nowSec + 120,
      });

      const resNbf = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: { 'cf-access-jwt-assertion': futureToken },
        }) as any,
        env
      );
      expect(((await resNbf.json()) as any).authenticated).toBe(false);

      // Mismatched audience
      const badAudEnv: Env = { ...env, CF_ACCESS_AUD: 'aud_required_abc' };
      const wrongAudToken = makeUnsignedJwt({
        aud: ['aud_different_xyz'],
        iss: 'https://testteam.cloudflareaccess.com',
        email: 'user@test.com',
      });

      const resAud = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: { 'cf-access-jwt-assertion': wrongAudToken },
        }) as any,
        badAudEnv
      );
      expect(((await resAud.json()) as any).authenticated).toBe(false);
    });
  });

  // =========================================================================
  // F02: Account Takeover Prevention on /api/auth/login
  // =========================================================================
  describe('F02: Unauthenticated Account Takeover Prevention on /api/auth/login', () => {
    let unactivatedEmail: string;

    beforeEach(async () => {
      unactivatedEmail = 'unactivated_target@company.org';
      await repo.createUser({
        name: 'Unactivated Target User',
        email: unactivatedEmail,
        role: 'member',
        password_hash: undefined, // null password_hash
      });
    });

    it('F02-ADV-1: Rejects arbitrary password set when tokens are completely omitted or empty', async () => {
      const emptyPayloads = [
        { email: unactivatedEmail, password: 'AttackerPassword123!' },
        { email: unactivatedEmail, password: 'AttackerPassword123!', inviteToken: '' },
        { email: unactivatedEmail, password: 'AttackerPassword123!', resetToken: '' },
        { email: unactivatedEmail, password: 'AttackerPassword123!', token: '' },
      ];

      const unknownRes = await app.fetch(new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'unknown_target@company.org', password: 'AttackerPassword123!' }),
      }), env);
      expect(unknownRes.status).toBe(401);
      const unknownBody = await unknownRes.json();

      for (const payload of emptyPayloads) {
        const req = new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(401);
        const body = (await res.json()) as any;
        expect(body).toEqual(unknownBody);
        expect(body.error).toEqual(expect.any(String));
        expect(res.headers.get('set-cookie')).toBeNull();
      }

      const whitespaceRes = await app.fetch(new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: unactivatedEmail, password: 'AttackerPassword123!', inviteToken: '   ' }),
      }), env);
      expect(whitespaceRes.status).toBe(400);
      expect(whitespaceRes.headers.get('set-cookie')).toBeNull();

      // Assert database record was NOT mutated
      const targetUser = await repo.getUserByEmail(unactivatedEmail);
      expect(targetUser?.password_hash).toBeNull();
    });

    it('F02-ADV-2: Rejects arbitrary password set with completely fake or random tokens', async () => {
      const fakeTokens = [
        'fake_invite_token_random_12345',
        '00000000-0000-0000-0000-000000000000',
        "' OR '1'='1",
        '<script>alert(1)</script>',
      ];

      for (const fakeToken of fakeTokens) {
        // As invite token
        const reqInvite = new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: unactivatedEmail,
            password: 'AttackerPassword123!',
            inviteToken: fakeToken,
          }),
        });
        const resInvite = await app.fetch(reqInvite as any, env);
        expect(resInvite.status).toBe(400);
        expect(await resInvite.json()).toEqual({ error: expect.any(String) });
        expect(resInvite.headers.get('set-cookie')).toBeNull();

        // As reset token
        const reqReset = new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: unactivatedEmail,
            password: 'AttackerPassword123!',
            resetToken: fakeToken,
          }),
        });
        const resReset = await app.fetch(reqReset as any, env);
        expect(resReset.status).toBe(400);
        expect(await resReset.json()).toEqual({ error: expect.any(String) });
        expect(resReset.headers.get('set-cookie')).toBeNull();
      }

      // Assert password_hash remains null
      const targetUser = await repo.getUserByEmail(unactivatedEmail);
      expect(targetUser?.password_hash).toBeNull();
    });

    it('F02-ADV-3: Rejects mismatched tokens belonging to another user', async () => {
      const otherEmail = 'victim_colleague@company.org';
      await repo.createUser({
        name: 'Colleague',
        email: otherEmail,
        role: 'member',
        password_hash: undefined,
      });

      // Valid tokens created for otherEmail
      const validInviteForOther = await repo.createInvite(otherEmail, 'ws_main', 'writer');
      const validResetForOther = await repo.createPasswordResetToken(otherEmail);

      // Attacker attempts to take over unactivatedEmail using otherEmail's tokens
      const crossInviteReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unactivatedEmail,
          password: 'AttackerPassword123!',
          inviteToken: validInviteForOther,
        }),
      });
      const crossInviteRes = await app.fetch(crossInviteReq as any, env);
      expect(crossInviteRes.status).toBe(400);
      expect(await crossInviteRes.json()).toEqual({ error: expect.any(String) });
      expect(crossInviteRes.headers.get('set-cookie')).toBeNull();

      const crossResetReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unactivatedEmail,
          password: 'AttackerPassword123!',
          resetToken: validResetForOther,
        }),
      });
      const crossResetRes = await app.fetch(crossResetReq as any, env);
      expect(crossResetRes.status).toBe(400);
      expect(await crossResetRes.json()).toEqual({ error: expect.any(String) });
      expect(crossResetRes.headers.get('set-cookie')).toBeNull();
      expect(await repo.peekInvite(validInviteForOther)).toMatchObject({ email: otherEmail, used_at: null });
      expect(await repo.validatePasswordResetToken(validResetForOther)).toMatchObject({ email: otherEmail });

      // Database integrity assertion
      const targetUser = await repo.getUserByEmail(unactivatedEmail);
      expect(targetUser?.password_hash).toBeNull();
    });

    it.each(['1', '123456', '1234567'])('F02-ADV-4: Rejects a password shorter than eight characters (%j) even with a valid token', async (password) => {
      const validInvite = await repo.createInvite(unactivatedEmail, 'ws_main', 'writer');
      const shortPassReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unactivatedEmail,
          password,
          inviteToken: validInvite,
        }),
      });
      const shortRes = await app.fetch(shortPassReq as any, env);
      expect(shortRes.status).toBe(400);
      const shortBody = (await shortRes.json()) as any;
      expect(shortBody.error).toContain('at least 8 characters');
      expect(shortBody.requiresPasswordSetup).toBe(true);

      const targetUser = await repo.getUserByEmail(unactivatedEmail);
      expect(targetUser?.password_hash).toBeNull();
      expect(await repo.peekInvite(validInvite)).not.toBeNull();
    });

    it('F02-ADV-5: Legitimate invite and reset tokens work, update password, and prevent token reuse', async () => {
      const validReset = await repo.createPasswordResetToken(unactivatedEmail);

      const resetLoginReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unactivatedEmail,
          password: 'NewLegitPassword123!',
          resetToken: validReset,
        }),
      });
      const resetRes = await app.fetch(resetLoginReq as any, env);
      expect(resetRes.status).toBe(200);
      const resetData = (await resetRes.json()) as any;
      expect(resetData.success).toBe(true);
      expect(resetData.token).toBeDefined();

      // Verify token in DB was consumed and cannot be reused
      const targetUser = await repo.getUserByEmail(unactivatedEmail);
      expect(targetUser?.password_hash).toBeDefined();
      expect(targetUser?.password_hash).not.toBeNull();
      expect(await verifyPassword('NewLegitPassword123!', targetUser!.password_hash!)).toBe(true);
      expect(await repo.validatePasswordResetToken(validReset)).toBeNull();

      // Attempting to reuse the consumed reset token fails
      const reuseReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unactivatedEmail,
          password: 'AnotherPassword123!',
          resetToken: validReset,
        }),
      });
      // Now that the account has a password_hash, login with wrong password fails
      const reuseRes = await app.fetch(reuseReq as any, env);
      expect(reuseRes.status).toBe(401);
      expect(await reuseRes.json()).toEqual({ error: expect.any(String) });
      expect(reuseRes.headers.get('set-cookie')).toBeNull();
      const afterReuse = await repo.getUserByEmail(unactivatedEmail);
      expect(afterReuse?.password_hash).toBe(targetUser?.password_hash);

      // But login with the newly set password succeeds
      const loginSuccessReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unactivatedEmail,
          password: 'NewLegitPassword123!',
        }),
      });
      const loginSuccessRes = await app.fetch(loginSuccessReq as any, env);
      expect(loginSuccessRes.status).toBe(200);
    });
  });

  // =========================================================================
  // F03: Adversarial Privilege Escalation on /api/users
  // =========================================================================
  describe('F03: Adversarial Privilege Escalation & User Management RBAC (/api/users)', () => {
    let superAdminToken: string;
    let superAdminId: string;
    let adminToken: string;
    let adminId: string;
    let memberToken: string;
    let memberId: string;
    let guestToken: string;
    let guestId: string;

    beforeEach(async () => {
      // Super Admin
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
        password_hash: await hashPassword('Super123!'),
      });
      superAdminId = sa.id;
      superAdminToken = await repo.createSession(sa.id);

      // Admin
      const adm = await repo.createUser({
        name: 'Team Admin',
        email: 'admin_user@vollko.example',
        role: 'admin',
        password_hash: await hashPassword('Admin123!'),
      });
      adminId = adm.id;
      adminToken = await repo.createSession(adm.id);

      // Regular Member
      const mem = await repo.createUser({
        name: 'Regular Member',
        email: 'member_user@vollko.example',
        role: 'member',
        password_hash: await hashPassword('Member123!'),
      });
      memberId = mem.id;
      memberToken = await repo.createSession(mem.id);

      // Guest
      const gst = await repo.createUser({
        name: 'Guest User',
        email: 'guest_user@vollko.example',
        role: 'guest',
        password_hash: await hashPassword('Guest123!'),
      });
      guestId = gst.id;
      guestToken = await repo.createSession(gst.id);
    });

    it('F03-ADV-1: POST /api/users - Unauthenticated and non-admin callers receive 401/403', async () => {
      // 1. Anonymous
      const anonRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Hacker', email: 'hacker@corp.com', role: 'member' }),
        }) as any,
        env
      );
      expect(anonRes.status).toBe(401);

      // 2. Guest
      const guestRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guestToken}` },
          body: JSON.stringify({ name: 'Guest Created', email: 'gc@corp.com', role: 'member' }),
        }) as any,
        env
      );
      expect(guestRes.status).toBe(403);
      expect((await guestRes.json() as any).error).toContain('Only administrators can create users');

      // 3. Member
      const memberRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
          body: JSON.stringify({ name: 'Member Created', email: 'mc@corp.com', role: 'member' }),
        }) as any,
        env
      );
      expect(memberRes.status).toBe(403);
      expect((await memberRes.json() as any).error).toContain('Only administrators can create users');
    });

    it('F03-ADV-2: POST /api/users - Admin cannot create admin or super_admin users (403)', async () => {
      // Admin trying to create admin
      const resCreateAdmin = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ name: 'Rogue Admin', email: 'rogue_admin@corp.com', role: 'admin' }),
        }) as any,
        env
      );
      expect(resCreateAdmin.status).toBe(403);
      expect((await resCreateAdmin.json() as any).error).toContain('Only super_admin can create admin or super_admin users');

      // Admin trying to create super_admin
      const resCreateSA = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ name: 'Rogue SA', email: 'rogue_sa@corp.com', role: 'super_admin' }),
        }) as any,
        env
      );
      expect(resCreateSA.status).toBe(403);
      expect((await resCreateSA.json() as any).error).toContain('Only super_admin can create admin or super_admin users');

      // Admin CAN create regular member
      const resCreateMember = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ name: 'Valid Member', email: 'valid_member@corp.com', role: 'member' }),
        }) as any,
        env
      );
      expect(resCreateMember.status).toBe(200);
      expect(((await resCreateMember.json()) as any).user.role).toBe('member');
    });

    it('F03-ADV-3: PATCH /api/users/:id - Member cannot self-escalate or modify another user', async () => {
      // Self-escalation to super_admin
      const resSelfSA = await app.fetch(
        new Request(`http://localhost/api/users/${memberId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
          body: JSON.stringify({ role: 'super_admin' }),
        }) as any,
        env
      );
      expect(resSelfSA.status).toBe(403);
      expect((await resSelfSA.json() as any).error).toContain('Users cannot change their own role');

      // Self-escalation to admin
      const resSelfAdmin = await app.fetch(
        new Request(`http://localhost/api/users/${memberId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
          body: JSON.stringify({ role: 'admin' }),
        }) as any,
        env
      );
      expect(resSelfAdmin.status).toBe(403);
      expect((await resSelfAdmin.json() as any).error).toContain('Users cannot change their own role');

      // Cross-user modification
      const resCrossMod = await app.fetch(
        new Request(`http://localhost/api/users/${adminId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
          body: JSON.stringify({ name: 'Hacked Admin' }),
        }) as any,
        env
      );
      expect(resCrossMod.status).toBe(403);
      expect((await resCrossMod.json() as any).error).toContain('Only administrators can modify other users');

      // Cross-user password change
      const resCrossPass = await app.fetch(
        new Request(`http://localhost/api/users/${adminId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
          body: JSON.stringify({ password: 'HackedPassword999!' }),
        }) as any,
        env
      );
      expect(resCrossPass.status).toBe(403);
    });

    it('F03-ADV-4: PATCH /api/users/:id - Admin cannot modify super_admin or grant super_admin role', async () => {
      // Admin modifying super_admin user
      const resModSA = await app.fetch(
        new Request(`http://localhost/api/users/${superAdminId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ name: 'Admin Changed SuperAdmin' }),
        }) as any,
        env
      );
      expect(resModSA.status).toBe(403);
      expect((await resModSA.json() as any).error).toContain('Only super_admin can modify super_admin accounts');

      // Admin attempting to elevate member to super_admin
      const resElevateSA = await app.fetch(
        new Request(`http://localhost/api/users/${memberId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ role: 'super_admin' }),
        }) as any,
        env
      );
      expect(resElevateSA.status).toBe(403);
      expect((await resElevateSA.json() as any).error).toContain('Only super_admin can grant the super_admin role');

      // Admin CAN modify regular member's non-super_admin fields
      const resModMember = await app.fetch(
        new Request(`http://localhost/api/users/${memberId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ job_title: 'Senior Engineer', department: 'R&D' }),
        }) as any,
        env
      );
      expect(resModMember.status).toBe(200);
      expect(((await resModMember.json()) as any).user.job_title).toBe('Senior Engineer');
    });

    it('F03-ADV-5: DELETE /api/users/:id - Protects usr_founder, prevents deleting last super_admin, enforces caller permissions', async () => {
      // 1. Non-admin deleting another user
      const memberDelOther = await app.fetch(
        new Request(`http://localhost/api/users/${adminId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${memberToken}` },
        }) as any,
        env
      );
      expect(memberDelOther.status).toBe(403);

      // 2. Admin deleting another user
      const adminDelOther = await app.fetch(
        new Request(`http://localhost/api/users/${memberId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        }) as any,
        env
      );
      expect(adminDelOther.status).toBe(403);
      expect((await adminDelOther.json() as any).error).toContain('Only super_admin can delete other user accounts');

      // 3. Founder account protection (even by super_admin)
      fakeDb._tables.users.set('usr_founder', {
        id: 'usr_founder',
        name: 'Vlad Founder',
        email: 'founder@vollko.example',
        role: 'super_admin',
        created_at: new Date().toISOString(),
        status: 'active',
      });
      const founderDel = await app.fetch(
        new Request('http://localhost/api/users/usr_founder', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }) as any,
        env
      );
      expect(founderDel.status).toBe(403);
      expect((await founderDel.json() as any).error).toContain('Cannot delete founder account');

      // 4. Preventing deletion of last super_admin
      // Remove other super_admins from DB
      for (const [id, u] of Array.from(fakeDb._tables.users.entries())) {
        if (id !== superAdminId) {
          const cfg = (ADMIN_USERS_CONFIG as any)[u.email?.toLowerCase()];
          if (cfg?.role === 'super_admin' || u.role === 'super_admin') {
            fakeDb._tables.users.delete(id);
          }
        }
      }

      const delLastSA = await app.fetch(
        new Request(`http://localhost/api/users/${superAdminId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }) as any,
        env
      );
      expect(delLastSA.status).toBe(403);
      expect((await delLastSA.json() as any).error).toContain('Cannot delete the last super_admin account');

      // 5. Member CAN delete their own account
      const selfDel = await app.fetch(
        new Request(`http://localhost/api/users/${memberId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${memberToken}` },
        }) as any,
        env
      );
      expect(selfDel.status).toBe(200);
      expect(await repo.getUserById(memberId)).toBeNull();
    });
  });

  // =========================================================================
  // F04: Workspace Member Management Authentication & Cross-Tenant Security
  // =========================================================================
  describe('F04: Workspace Member Management Authentication, Authorization & Isolation', () => {
    let wsAOwnerToken: string;
    let wsAOwnerId: string;
    let wsAWriterToken: string;
    let wsAWriterId: string;
    let wsBAdminToken: string;
    let wsBAdminId: string;
    let candidateUserId: string;

    beforeEach(async () => {
      // WS A Owner
      const ownerA = await repo.createUser({
        name: 'Workspace A Owner',
        email: 'owner_a@vollko.example',
        role: 'member',
      });
      wsAOwnerId = ownerA.id;
      wsAOwnerToken = await repo.createSession(ownerA.id);

      // WS A Writer
      const writerA = await repo.createUser({
        name: 'Workspace A Writer',
        email: 'writer_a@vollko.example',
        role: 'member',
      });
      wsAWriterId = writerA.id;
      wsAWriterToken = await repo.createSession(writerA.id);

      // Candidate User
      const candidate = await repo.createUser({
        name: 'Candidate Collab',
        email: 'candidate@vollko.example',
        role: 'member',
      });
      candidateUserId = candidate.id;

      // Seed Workspace A
      fakeDb._tables.workspaces.set('ws_alpha', {
        id: 'ws_alpha',
        name: 'Alpha WS',
        owner_id: wsAOwnerId,
        is_team: 1,
        is_public: 0,
        created_at: new Date().toISOString(),
      });
      fakeDb._tables.workspaceMembers.set(`ws_alpha:${wsAOwnerId}`, {
        workspace_id: 'ws_alpha',
        user_id: wsAOwnerId,
        role: 'owner',
        created_at: new Date().toISOString(),
      });
      fakeDb._tables.workspaceMembers.set(`ws_alpha:${wsAWriterId}`, {
        workspace_id: 'ws_alpha',
        user_id: wsAWriterId,
        role: 'writer',
        created_at: new Date().toISOString(),
      });

      // WS B Admin (User belonging to Workspace B only)
      const adminB = await repo.createUser({
        name: 'Workspace B Admin',
        email: 'admin_b@vollko.example',
        role: 'member',
      });
      wsBAdminId = adminB.id;
      wsBAdminToken = await repo.createSession(adminB.id);

      fakeDb._tables.workspaces.set('ws_beta', {
        id: 'ws_beta',
        name: 'Beta WS',
        owner_id: wsBAdminId,
        is_team: 1,
        is_public: 0,
        created_at: new Date().toISOString(),
      });
      fakeDb._tables.workspaceMembers.set(`ws_beta:${wsBAdminId}`, {
        workspace_id: 'ws_beta',
        user_id: wsBAdminId,
        role: 'owner',
        created_at: new Date().toISOString(),
      });
    });

    it('F04-ADV-1: Rejects unauthenticated calls with 401 across all workspace member routes', async () => {
      // GET
      const getRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_alpha/members'), env);
      expect(getRes.status).toBe(401);

      // POST
      const postRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_alpha/members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: candidateUserId, role: 'reader' }),
        }),
        env
      );
      expect(postRes.status).toBe(401);

      // DELETE
      const delRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_alpha/members/${candidateUserId}`, { method: 'DELETE' }),
        env
      );
      expect(delRes.status).toBe(401);
    });

    it('F04-ADV-2: Rejects invalid or malicious workspace roles with 400', async () => {
      const invalidRoles = ['super_admin', 'root', 'admin_owner', 'sql_inject', 'guest', '<script>'];

      for (const badRole of invalidRoles) {
        const req = new Request('http://localhost/api/workspaces/ws_alpha/members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wsAOwnerToken}` },
          body: JSON.stringify({ user_id: candidateUserId, role: badRole }),
        });
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(400);
        expect((await res.json() as any).error).toContain('Invalid workspace role');
      }
    });

    it('F04-ADV-3: Regular workspace member cannot add or delete other members (403)', async () => {
      // Writer in WS Alpha attempts to add candidate
      const addRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_alpha/members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wsAWriterToken}` },
          body: JSON.stringify({ user_id: candidateUserId, role: 'reader' }),
        }) as any,
        env
      );
      expect(addRes.status).toBe(403);
      expect((await addRes.json() as any).error).toContain('Only workspace admins or owners can add members');

      // Writer in WS Alpha attempts to delete owner
      const delRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_alpha/members/${wsAOwnerId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${wsAWriterToken}` },
        }) as any,
        env
      );
      expect(delRes.status).toBe(403);
      expect((await delRes.json() as any).error).toContain('Only workspace admins or owners can remove members');
    });

    it('F04-ADV-4: Cross-tenant attack prevention: User in Workspace B cannot modify members of Workspace A', async () => {
      // User B attempts to add member to Workspace Alpha
      const crossAddRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_alpha/members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wsBAdminToken}` },
          body: JSON.stringify({ user_id: candidateUserId, role: 'reader' }),
        }) as any,
        env
      );
      expect(crossAddRes.status).toBe(403);
      expect((await crossAddRes.json() as any).error).toContain('Only workspace admins or owners can add members');

      // User B attempts to remove existing member from Workspace Alpha
      const crossDelRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_alpha/members/${wsAWriterId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${wsBAdminToken}` },
        }) as any,
        env
      );
      expect(crossDelRes.status).toBe(403);
      expect((await crossDelRes.json() as any).error).toContain('Only workspace admins or owners can remove members');
    });

    it('F04-ADV-5: Workspace Admin cannot remove Workspace Owner (403)', async () => {
      // Promote writer to admin in Workspace Alpha
      fakeDb._tables.workspaceMembers.set(`ws_alpha:${wsAWriterId}`, {
        workspace_id: 'ws_alpha',
        user_id: wsAWriterId,
        role: 'admin',
        created_at: new Date().toISOString(),
      });

      // Admin attempts to remove workspace owner
      const delOwnerRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_alpha/members/${wsAOwnerId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${wsAWriterToken}` },
        }) as any,
        env
      );
      expect(delOwnerRes.status).toBe(403);
      expect((await delOwnerRes.json() as any).error).toContain('Admins cannot remove workspace owners');
    });
  });

  // =========================================================================
  // F05: Anonymous Access Blocked on PATCH /api/auth/profile
  // =========================================================================
  describe('F05: Anonymous Access Blocked on PATCH /api/auth/profile', () => {
    it('F05-ADV-1: Rejects unauthenticated calls to PATCH /api/auth/profile with 401', async () => {
      const payloads = [
        {},
        { name: 'Anonymous Hacker' },
        { job_title: 'CEO', department: 'Executive' },
        { avatar_url: 'https://evil.corp/avatar.png' },
      ];

      for (const payload of payloads) {
        const req = new Request('http://localhost/api/auth/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(401);
        const data = (await res.json()) as any;
        expect(data.error).toBe('Unauthorized');
      }
    });

    it('F05-ADV-2: Rejects profile mutation when spoofed header is provided in production mode', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_boundary_test',
      };

      const spoofReq = new Request('http://localhost/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'cf-access-authenticated-user-email': 'founder@example.com',
        },
        body: JSON.stringify({ name: 'Tampered Profile' }),
      });

      const res = await app.fetch(spoofReq as any, prodEnv);
      expect(res.status).toBe(401);
      expect(((await res.json()) as any).error).toBe('Unauthorized');
    });

    it('F05-ADV-3: Authenticated profile update cannot tamper with role, email, or password_hash', async () => {
      const user = await repo.createUser({
        name: 'Honest Employee',
        email: 'honest@vollko.example',
        role: 'member',
        password_hash: await hashPassword('SafePass123!'),
      });
      const token = await repo.createSession(user.id);

      // Malicious payload attempting to escalate role and change email/password
      const maliciousPayload = {
        name: 'Honest Employee Renamed',
        job_title: 'Staff Architect',
        role: 'super_admin',
        email: 'escalated@vollko.example',
        password_hash: 'tampered_hash',
        password: 'HackedPassword123!',
        status: 'inactive',
      };

      const patchReq = new Request('http://localhost/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(maliciousPayload),
      });

      const res = await app.fetch(patchReq as any, env);
      expect(res.status).toBe(200);

      // Verify that permitted fields were updated, but role and email were unaffected
      const dbUser = await repo.getUserById(user.id);
      expect(dbUser?.name).toBe('Honest Employee Renamed');
      expect(dbUser?.job_title).toBe('Staff Architect');
      expect(dbUser?.role).toBe('member'); // UNCHANGED
      expect(dbUser?.email).toBe('honest@vollko.example'); // UNCHANGED
      expect(dbUser?.status).toBe('active'); // UNCHANGED

      // Verify password was NOT changed by arbitrary PATCH
      const passValid = await verifyPassword('SafePass123!', dbUser?.password_hash!);
      expect(passValid).toBe(true);
    });
  });

  // =========================================================================
  // F06: Secure SMTP Environment Configuration & Leakage Prevention
  // =========================================================================
  describe('F06: Secure SMTP Environment Configuration & Password Leakage Prevention', () => {
    it('F06-ADV-1: getSmtpConfig returns localhost and empty credentials when env is empty', () => {
      const cfg = getSmtpConfig({} as any);
      expect(cfg.host).toBe('localhost');
      expect(cfg.port).toBe(587);
      expect(cfg.user).toBe('');
      expect(cfg.pass).toBe('');
      expect(cfg.fromName).toBe('PMTool Vollko');
      expect(cfg.fromAddr).toBe('noreply@vollko.example');
      expect(cfg.secure).toBe(false);

      // Assert complete absence of old hardcoded credentials
      expect(cfg.host.toLowerCase()).not.toContain('zoho');
      expect(cfg.pass).not.toContain('xiies');
      expect(cfg.user).not.toContain('founder@vollko.example');
    });

    it('F06-ADV-2: sendEmail safely reports missing credentials without throwing uncaught errors', async () => {
      const emailOptions = {
        to: 'recipient@client.org',
        subject: 'Important Notification',
        text: 'Hello World',
      };

      // In test environment without cloudflare:sockets, returns mock success or graceful failure
      const result = await sendEmail(emailOptions, {} as any);
      expect(result).toBeDefined();
      expect(typeof result.success).toBe('boolean');
    });

    it('F06-ADV-3: getSmtpConfig preserves explicit production configuration bindings', () => {
      const prodSmtpEnv: Env = {
        ...env,
        SMTP_HOST: 'smtp.mailgun.org',
        SMTP_PORT: 465,
        SMTP_USER: 'postmaster@mg.vollko.example',
        SMTP_PASS: 'secret_key_mg_prod_888',
        SMTP_FROM_NAME: 'Vollko Dispatch',
        SMTP_FROM_ADDR: 'dispatch@vollko.example',
        SMTP_SECURE: 'true',
      };

      const cfg = getSmtpConfig(prodSmtpEnv);
      expect(cfg.host).toBe('smtp.mailgun.org');
      expect(cfg.port).toBe(465);
      expect(cfg.user).toBe('postmaster@mg.vollko.example');
      expect(cfg.pass).toBe('secret_key_mg_prod_888');
      expect(cfg.fromName).toBe('Vollko Dispatch');
      expect(cfg.fromAddr).toBe('dispatch@vollko.example');
      expect(cfg.secure).toBe(true);
    });
  });

  // =========================================================================
  // F07: Socket.IO Route Pattern Matching
  // =========================================================================
  describe('F07: Socket.IO Route Pattern Matching without Trailing Slash', () => {
    it('F07-ADV-1: Matches /socket.io without trailing slash with various query parameters', async () => {
      const testCases = [
        'http://localhost/socket.io?spaceId=ws_alpha&EIO=4&transport=websocket',
        'http://localhost/socket.io?spaceId=ws_beta&EIO=4&transport=polling&t=P8h7f00',
        'http://localhost/socket.io?workspaceId=ws_gamma&EIO=4',
        'http://localhost/socket.io',
      ];

      for (const url of testCases) {
        const req = new Request(url, {
          method: 'GET',
          headers: { 'x-user-email': 'founder@vollko.example' },
        });
        const res = await app.fetch(req as any, env);
        // Successfully routed to forwardToSyncDO, returning 200 from Fake DO
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(text).not.toContain('PMTool Cloudflare Worker Active');
        expect(text).toContain('WorkspaceSyncDO active');
      }
    });

    it('F07-ADV-2: Matches /socket.io/* paths correctly', async () => {
      const testCases = [
        'http://localhost/socket.io/?spaceId=ws_alpha&EIO=4&transport=polling',
        'http://localhost/socket.io/handshake?spaceId=ws_beta',
      ];

      for (const url of testCases) {
        const req = new Request(url, {
          method: 'GET',
          headers: { 'x-user-email': 'founder@vollko.example' },
        });
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(text).not.toContain('PMTool Cloudflare Worker Active');
        expect(text).toContain('WorkspaceSyncDO active');
      }
    });

    it('F07-ADV-3: Malicious or non-matching routes do not match /socket.io handler', async () => {
      // Route that has prefix /socket.io-attack
      const req = new Request('http://localhost/socket.io-attack', {
        method: 'GET',
      });
      const res = await app.fetch(req as any, env);
      const text = await res.text();
      // It does NOT invoke forwardToSyncDO
      expect(text).not.toContain('WorkspaceSyncDO active');
      expect(text).toBe('PMTool Cloudflare Worker Active');
    });
  });
});
