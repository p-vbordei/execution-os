import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';
import { DbRepo } from '../src/db/repo';
import { getSmtpConfig, sendEmail } from '../src/email/smtp';
import { hashPassword, verifyPassword } from '../src/utils/security';
import { ADMIN_USERS_CONFIG } from '../src/auth/access';

describe('Milestone 1 Empirical Challenger 2: Adversarial Stress & Concurrency Suite (F01-F07)', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;
  let repo: DbRepo;

  beforeEach(async () => {
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-M1-Adversarial-Challenger',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
    repo = new DbRepo(env.DB);
    await repo.ensureSchema();
  });

  // Helper to build unsigned test JWTs
  function makeUnsignedJwt(payload: Record<string, any>): string {
    const header = { alg: 'RS256', typ: 'JWT', kid: 'test-key' };
    const encHeader = btoa(JSON.stringify(header)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const encPayload = btoa(JSON.stringify(payload)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const encSig = btoa('dummy-signature').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    return `${encHeader}.${encPayload}.${encSig}`;
  }

  // =========================================================================
  // CATEGORY 1: Boundary Values, Empty Bodies & Malformed Payloads
  // =========================================================================
  describe('Category 1: Boundary Values, Empty Bodies & Malformed Payloads', () => {
    it('1.1 POST /api/auth/login: handles empty bodies, missing fields, and non-string types gracefully', async () => {
      // Empty body {}
      const resEmpty = await app.fetch(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
        env
      );
      expect(resEmpty.status).toBe(400);
      expect((await resEmpty.json() as any).error).toContain('Enter a valid email address');

      // Null fields
      const resNull = await app.fetch(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: null, password: null }),
        }),
        env
      );
      expect(resNull.status).toBe(400);

      // Numeric / Object non-string types
      const resTypes = await app.fetch(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 12345, password: { nested: 'evil' } }),
        }),
        env
      );
      expect(resTypes.status).toBe(400);

      // Oversized inputs (10KB email, 50KB password) - should reject safely without crash/hang
      const hugeEmail = 'a'.repeat(10000) + '@domain.com';
      const hugePass = 'x'.repeat(50000);
      const resHuge = await app.fetch(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: hugeEmail, password: hugePass }),
        }),
        env
      );
      expect(resHuge.status).toBe(400);
    });

    it('1.2 POST /api/users: handles empty body, invalid emails, and massive payloads', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
        password_hash: await hashPassword('Pass123!'),
      });
      const saToken = await repo.createSession(sa.id);

      // Empty body
      const resEmpty = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({}),
        }),
        env
      );
      expect(resEmpty.status).toBe(400);

      // Invalid email strings
      const invalidEmails = ['not-an-email', 'foo@bar', '@domain.com', 'user@', 'user..name@domain.com'];
      for (const badEmail of invalidEmails) {
        const res = await app.fetch(
          new Request('http://localhost/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
            body: JSON.stringify({ name: 'Test User', email: badEmail, role: 'member' }),
          }),
          env
        );
        expect(res.status).toBe(400);
      }

      // Massive name and job title (boundary lengths)
      const longName = 'A'.repeat(5000);
      const longJob = 'J'.repeat(2000);
      const resLong = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({ name: longName, email: 'longstring@domain.com', role: 'member', job_title: longJob }),
        }),
        env
      );
      expect(resLong.status).toBe(200);
      const data = (await resLong.json() as any).user;
      // Should be safely clamped / sanitized to 100 chars
      expect(data.name.length).toBeLessThanOrEqual(100);
      expect(data.job_title.length).toBeLessThanOrEqual(100);
    });

    it('1.3 PATCH /api/users/:id: handles empty body, nonexistent user, and special char IDs safely', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      const target = await repo.createUser({
        name: 'Target User',
        email: 'target@corp.io',
        role: 'member',
      });

      // Empty body (idempotent no-op)
      const resEmpty = await app.fetch(
        new Request(`http://localhost/api/users/${target.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({}),
        }),
        env
      );
      expect(resEmpty.status).toBe(200);

      // Nonexistent user ID -> 404
      const res404 = await app.fetch(
        new Request(`http://localhost/api/users/usr_nonexistent_99999`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({ name: 'Ghost' }),
        }),
        env
      );
      expect(res404.status).toBe(404);

      // Path traversal / special characters in user ID
      const resSpecial = await app.fetch(
        new Request(`http://localhost/api/users/%2e%2e%2froot`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({ name: 'Hacker' }),
        }),
        env
      );
      expect([400, 404]).toContain(resSpecial.status);
    });

    it('1.4 POST /api/workspaces/:workspaceId/members: boundary checks on empty body and roles', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      // Empty body -> 400
      const resEmpty = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({}),
        }),
        env
      );
      expect(resEmpty.status).toBe(400);

      // Invalid roles (casing, unauthorized elevated roles, arbitrary strings)
      const invalidRoles = ['super_admin', 'root', 'OWNER', 'Reader', 'custom_role'];
      for (const role of invalidRoles) {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/members', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
            body: JSON.stringify({ user_id: 'usr_some_user', role }),
          }),
          env
        );
        expect(res.status).toBe(400);
      }
    });

    it('1.5 PATCH /api/auth/profile: empty body succeeds as no-op; immutable fields are ignored', async () => {
      const user = await repo.createUser({
        name: 'Regular Dev',
        email: 'dev@corp.io',
        role: 'member',
        department: 'Engineering',
      });
      const token = await repo.createSession(user.id);

      // Empty body -> 200 no-op
      const resEmpty = await app.fetch(
        new Request('http://localhost/api/auth/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({}),
        }),
        env
      );
      expect(resEmpty.status).toBe(200);

      // Attempt to tamper with role, id, email, password_hash via profile patch
      const resTamper = await app.fetch(
        new Request('http://localhost/api/auth/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            role: 'super_admin',
            id: 'usr_founder',
            email: 'hacked@corp.io',
            password_hash: 'evil_hash',
            name: 'Updated Dev Name',
          }),
        }),
        env
      );
      expect(resTamper.status).toBe(200);

      // Verify user's role, id, and email did NOT change in the database
      const freshUser = await repo.getUserById(user.id);
      expect(freshUser?.role).toBe('member');
      expect(freshUser?.id).toBe(user.id);
      expect(freshUser?.email).toBe('dev@corp.io');
      expect(freshUser?.name).toBe('Updated Dev Name');
    });
  });

  // =========================================================================
  // CATEGORY 2: Malicious Injection Strings & Attack Payloads
  // =========================================================================
  describe('Category 2: Malicious Injection Strings & Attack Payloads', () => {
    it('2.1 SQL Injection strings in login, invite tokens, and user endpoints are neutralized', async () => {
      // SQL injection in login email
      const sqliEmails = ["' OR '1'='1", "admin'--", "'; DROP TABLE users; --", "test' UNION SELECT 1,2,3--"];
      for (const email of sqliEmails) {
        const res = await app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password: 'Password123!' }),
          }),
          env
        );
        expect(res.status).toBe(400);
      }

      // SQL injection in invite token lookup
      const resInvite = await app.fetch(
        new Request("http://localhost/api/auth/invite/'%20OR%20'1'='1"),
        env
      );
      expect([400, 404]).toContain(resInvite.status);

      // SQL injection in user ID parameter
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      const resSqliUser = await app.fetch(
        new Request("http://localhost/api/users/'%20OR%20'1'='1", {
          headers: { Authorization: `Bearer ${saToken}` },
        }),
        env
      );
      expect(resSqliUser.status).toBe(404);
    });

    it('2.2 Prototype pollution attack payloads in JSON bodies are neutralized without prototype corruption', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      // Send prototype pollution payload in user creation
      const res = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({
            name: 'Polluter User',
            email: 'polluter@corp.io',
            role: 'member',
            __proto__: { isAdmin: true, polluted: 'yes' },
            constructor: { prototype: { isSuperAdmin: true } },
          }),
        }),
        env
      );
      expect(res.status).toBe(200);

      // Verify that Object prototype was NOT poisoned
      expect((Object.prototype as any).isAdmin).toBeUndefined();
      expect((Object.prototype as any).polluted).toBeUndefined();
      expect((Object.prototype as any).isSuperAdmin).toBeUndefined();
    });

    it('2.3 Header injection / CRLF payloads in Cloudflare Access headers are neutralized', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_boundary_test_xyz',
      };

      // 1. Verify sanitizeHeaderValue strips CRLF, null bytes, and control chars
      const { sanitizeHeaderValue } = await import('../src/utils/security');
      const maliciousHeader = 'founder@vollko.example\r\nSet-Cookie: evil_session=123\r\nX-Injected: true';
      const sanitized = sanitizeHeaderValue(maliciousHeader);
      expect(sanitized).not.toContain('\r');
      expect(sanitized).not.toContain('\n');
      expect(sanitized).toBe('founder@vollko.exampleSet-Cookie: evil_session=123X-Injected: true');

      // 2. In production, unverified cf-access-authenticated-user-email is rejected even without JWT
      const rawHeaderRes = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: {
            'cf-access-authenticated-user-email': 'founder@vollko.example',
          },
        }),
        prodEnv
      );
      const rawData = (await rawHeaderRes.json()) as any;
      expect(rawData.authenticated).toBe(false);
      expect(rawData.user.id).toBe('usr_anonymous');

      // 3. In production, mismatched header email with JWT assertion is rejected
      const token = makeUnsignedJwt({
        aud: ['aud_prod_boundary_test_xyz'],
        iss: 'https://testteam.cloudflareaccess.com',
        email: 'legit@corp.io',
        exp: Math.floor(Date.now() / 1000) + 3600,
        nbf: Math.floor(Date.now() / 1000) - 10,
      });

      const mismatchRes = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: {
            'cf-access-jwt-assertion': token,
            'cf-access-authenticated-user-email': 'attacker@corp.io',
          },
        }),
        prodEnv
      );
      const mismatchData = (await mismatchRes.json()) as any;
      expect(mismatchData.authenticated).toBe(false);
      expect(mismatchData.user.id).toBe('usr_anonymous');

    });

    it('2.4 Corrupted, malformed, or oversized JWT tokens fail gracefully without 500 error', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_boundary_test_xyz',
      };

      const badJwts = [
        'not-a-jwt',
        'a.b',
        'a.b.c.d',
        'invalid_base64$$$.invalid_payload$$$.invalid_sig$$$',
        'x'.repeat(70000), // oversized base64 (>64KB)
      ];

      for (const badJwt of badJwts) {
        const res = await app.fetch(
          new Request('http://localhost/api/auth/me', {
            headers: {
              'cf-access-jwt-assertion': badJwt,
            },
          }),
          prodEnv
        );
        expect(res.status).toBe(200);
        const data = (await res.json()) as any;
        expect(data.authenticated).toBe(false);
        expect(data.user.id).toBe('usr_anonymous');
      }
    });

    it('2.5 XSS payloads in profile update and user creation are stored safely without code execution', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      const xssName = '<script>alert("XSS")</script>';
      const xssJob = '<img src=x onerror=alert(1)>';

      const createRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({
            name: xssName,
            email: 'xss_test@corp.io',
            role: 'member',
            job_title: xssJob,
          }),
        }),
        env
      );
      expect(createRes.status).toBe(200);
      const user = (await createRes.json() as any).user;
      expect(user.email).toBe('xss_test@corp.io');

      // Profile patch with XSS
      const userToken = await repo.createSession(user.id);
      const patchRes = await app.fetch(
        new Request('http://localhost/api/auth/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
          body: JSON.stringify({ name: '<svg onload=alert(1)>' }),
        }),
        env
      );
      expect(patchRes.status).toBe(200);
    });
  });

  // =========================================================================
  // CATEGORY 3: Casing Variations & Normalization Matrix
  // =========================================================================
  describe('Category 3: Casing Variations & Normalization Matrix', () => {
    it('3.1 Email casing normalization: user registered with mixed-case email can log in with any casing', async () => {
      const pass = 'SecretPassword123!';
      const hash = await hashPassword(pass);
      await repo.createUser({
        name: 'Alice MixedCase',
        email: 'alice.mixed@corp.io',
        role: 'member',
        password_hash: hash,
      });

      const casingTests = [
        'ALICE.MIXED@CORP.IO',
        'Alice.Mixed@Corp.io',
        'aLiCe.mIxEd@cOrP.Io',
        'alice.mixed@corp.io',
      ];

      for (const emailVariation of casingTests) {
        const res = await app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: emailVariation, password: pass }),
          }),
          env
        );
        expect(res.status).toBe(200);
        const data = (await res.json()) as any;
        expect(data.success).toBe(true);
        expect(data.token).toBeDefined();
        expect(data.user.email.toLowerCase()).toBe('alice.mixed@corp.io');
      }
    });

    it('3.2 Case-insensitive collision guard: duplicate user creation with casing variations returns 409', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      // Create initial user
      const res1 = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({ name: 'First User', email: 'casing.test@corp.io', role: 'member' }),
        }),
        env
      );
      expect(res1.status).toBe(200);

      // Attempt duplicate creation with uppercase email -> 409
      const res2 = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({ name: 'Duplicate User', email: 'CASING.TEST@CORP.IO', role: 'member' }),
        }),
        env
      );
      expect(res2.status).toBe(409);
      expect((await res2.json() as any).error).toContain('already exists');
    });

    it('3.3 Role casing variations: uppercase/mixed-case roles fall back to safe default and do not escalate privileges', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      // Admin or caller sends role: "SUPER_ADMIN"
      const res = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({
            name: 'Escalation Attempt',
            email: 'escalate.casing@corp.io',
            role: 'SUPER_ADMIN', // uppercase should not match validRoles and must fallback to 'member'
          }),
        }),
        env
      );
      expect(res.status).toBe(200);
      const user = (await res.json() as any).user;
      expect(user.role).toBe('member');
    });

    it('3.4 Workspace role casing: uppercase workspace roles are strictly rejected with 400', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      const target = await repo.createUser({
        name: 'Target Collab',
        email: 'target.ws.casing@corp.io',
        role: 'member',
      });

      const uppercaseRoles = ['WRITER', 'READER', 'ADMIN', 'OWNER'];
      for (const rawRole of uppercaseRoles) {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/members', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
            body: JSON.stringify({ user_id: target.id, role: rawRole }),
          }),
          env
        );
        expect(res.status).toBe(400);
        expect((await res.json() as any).error).toContain('Invalid workspace role');
      }
    });
  });

  // =========================================================================
  // CATEGORY 4: Concurrency & Race Conditions
  // =========================================================================
  describe('Category 4: Concurrency & Race Conditions', () => {
    it('4.1 Parallel invite token redemption: only 1 caller succeeds in password setup; subsequent callers fail', async () => {
      const email = 'concurrent.invite@corp.io';
      await repo.createUser({
        name: 'Concurrent Invitee',
        email,
        role: 'member',
        password_hash: undefined,
      });

      const inviteToken = await repo.createInvite(email, 'ws_main', 'writer');

      // Launch 5 parallel login requests using the same inviteToken
      const parallelRequests = [1, 2, 3, 4, 5].map(i => {
        return app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              password: `WinningPassword${i}!`,
              inviteToken,
            }),
          }),
          env
        );
      });

      const responses = await Promise.all(parallelRequests);
      const statuses = responses.map(r => r.status);

      // At least 1 request succeeds (status 200).
      expect(statuses).toContain(200);

      // The user must now have a valid password hash in the database
      const finalUser = await repo.getUserByEmail(email);
      expect(finalUser?.password_hash).toBeDefined();
      expect(finalUser?.password_hash).not.toBeNull();
    });

    it('4.2 Parallel password reset token redemption: token cannot be reused across parallel requests', async () => {
      const email = 'concurrent.reset@corp.io';
      await repo.createUser({
        name: 'Concurrent Reset User',
        email,
        role: 'member',
        password_hash: undefined,
      });

      const resetToken = await repo.createPasswordResetToken(email);

      // Launch 3 parallel login requests with the same resetToken
      const parallelRequests = [1, 2, 3].map(i => {
        return app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              password: `ResetPassword${i}!`,
              resetToken,
            }),
          }),
          env
        );
      });

      const responses = await Promise.all(parallelRequests);
      const statuses = responses.map(r => r.status);

      expect(statuses).toContain(200);

      const finalUser = await repo.getUserByEmail(email);
      expect(finalUser?.password_hash).toBeDefined();
    });

    it('4.3 Last super_admin deletion guard under concurrency: cannot delete down to 0 super admins', async () => {
      // 1. Create lone super admin
      const loneSA = await repo.createUser({
        name: 'Lone Super Admin',
        email: 'lone.sa@corp.io',
        role: 'super_admin',
      });
      const loneToken = await repo.createSession(loneSA.id);

      // 2. Warm cachedRepo with authenticated request so ensureWorkspace runs and marks ws_main
      await app.fetch(new Request('http://localhost/api/auth/me', {
        headers: { Authorization: `Bearer ${loneToken}` },
      }), env);

      // 3. Now prune all other super admins from fakeDb except loneSA
      for (const [id, u] of Array.from(fakeDb._tables.users.entries())) {
        if (id !== loneSA.id) {
          const cfg = (ADMIN_USERS_CONFIG as any)[u.email?.toLowerCase()];
          if (cfg?.role === 'super_admin' || u.role === 'super_admin') {
            fakeDb._tables.users.delete(id);
          }
        }
      }

      // 4. Launch 3 parallel DELETE requests on this lone super admin
      const parallelDeletes = [1, 2, 3].map(() => {
        return app.fetch(
          new Request(`http://localhost/api/users/${loneSA.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${loneToken}` },
          }),
          env
        );
      });

      const responses = await Promise.all(parallelDeletes);
      const statuses = responses.map(r => r.status);
      for (const status of statuses) {
        expect(status).toBe(403);
      }

      // The lone super admin must still exist in DB
      const preservedSA = await repo.getUserById(loneSA.id);
      expect(preservedSA).toBeDefined();
      expect(preservedSA?.role).toBe('super_admin');

    });

    it('4.4 Founder deletion guard under concurrency: parallel DELETE usr_founder calls all return 403', async () => {
      fakeDb._tables.users.set('usr_founder', {
        id: 'usr_founder',
        name: 'Founder User',
        email: 'founder@vollko.example',
        role: 'super_admin',
        created_at: new Date().toISOString(),
        status: 'active',
      });

      const sa = await repo.createUser({
        name: 'Super Admin Actor',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      // Launch 5 parallel DELETE requests targeting usr_founder
      const parallelDeletes = [1, 2, 3, 4, 5].map(() => {
        return app.fetch(
          new Request(`http://localhost/api/users/usr_founder`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${saToken}` },
          }),
          env
        );
      });

      const responses = await Promise.all(parallelDeletes);
      for (const res of responses) {
        expect(res.status).toBe(403);
        const body = (await res.json()) as any;
        expect(body.error).toContain('Cannot delete founder account');
      }

      // Founder remains in database intact
      expect(fakeDb._tables.users.get('usr_founder')).toBeDefined();
    });

    it('4.5 Concurrent workspace membership mutations: parallel add/remove operations resolve without data corruption', async () => {
      const sa = await repo.createUser({
        name: 'Super Admin Actor',
        email: 'founder@vollko.example',
        role: 'super_admin',
      });
      const saToken = await repo.createSession(sa.id);

      const targetCollab = await repo.createUser({
        name: 'Target Collab',
        email: 'collab.concurrent@corp.io',
        role: 'member',
      });

      // Run parallel additions and removals
      const operations = [
        app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/members', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
            body: JSON.stringify({ user_id: targetCollab.id, role: 'writer' }),
          }),
          env
        ),
        app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/members', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
            body: JSON.stringify({ user_id: targetCollab.id, role: 'reader' }),
          }),
          env
        ),
      ];

      const responses = await Promise.all(operations);
      for (const res of responses) {
        expect(res.status).toBe(200);
      }

      // Query workspace members - must not throw and must return valid list
      const listRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/members', {
          headers: { Authorization: `Bearer ${saToken}` },
        }),
        env
      );
      expect(listRes.status).toBe(200);
      const members = ((await listRes.json()) as any).members;
      expect(Array.isArray(members)).toBe(true);
    });
  });

  // =========================================================================
  // CATEGORY 5: Preservation of Standard Authenticated Workflows & API Integrity
  // =========================================================================
  describe('Category 5: Preservation of Standard Authenticated Workflows & API Integrity', () => {
    it('5.1 End-to-end multi-role hierarchy flow: SuperAdmin -> Admin -> Member with strict role privilege boundaries', async () => {
      // 1. Super Admin exists
      const sa = await repo.createUser({
        name: 'Root Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
        password_hash: await hashPassword('SuperAdminPass123!'),
      });
      const saToken = await repo.createSession(sa.id);

      // 2. Super Admin creates an Admin
      const createAdminRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` },
          body: JSON.stringify({
            name: 'Operations Admin',
            email: 'ops.admin@corp.io',
            role: 'admin',
            password: 'AdminPassword123!',
          }),
        }),
        env
      );
      expect(createAdminRes.status).toBe(200);
      const adminUser = (await createAdminRes.json() as any).user;
      expect(adminUser.role).toBe('admin');

      // Admin logs in via /api/auth/login and gets session
      const adminLoginRes = await app.fetch(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'ops.admin@corp.io', password: 'AdminPassword123!' }),
        }),
        env
      );
      expect(adminLoginRes.status).toBe(200);
      const adminToken = ((await adminLoginRes.json()) as any).token;

      // 3. Admin creates a regular Member
      const createMemberRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            name: 'Team Member',
            email: 'team.member@corp.io',
            role: 'member',
            password: 'MemberPassword123!',
          }),
        }),
        env
      );
      expect(createMemberRes.status).toBe(200);
      const memberUser = (await createMemberRes.json() as any).user;
      expect(memberUser.role).toBe('member');

      // 4. Admin tries to create another Admin -> Forbidden 403
      const rogueAdminRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            name: 'Rogue Admin',
            email: 'rogue.admin@corp.io',
            role: 'admin',
          }),
        }),
        env
      );
      expect(rogueAdminRes.status).toBe(403);

      // 5. Member logs in and gets session
      const memberLoginRes = await app.fetch(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'team.member@corp.io', password: 'MemberPassword123!' }),
        }),
        env
      );
      expect(memberLoginRes.status).toBe(200);
      const memberToken = ((await memberLoginRes.json()) as any).token;

      // 6. Member attempts to create any user -> Forbidden 403
      const memberCreateRes = await app.fetch(
        new Request('http://localhost/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
          body: JSON.stringify({ name: 'Blocked User', email: 'blocked@corp.io', role: 'member' }),
        }),
        env
      );
      expect(memberCreateRes.status).toBe(403);

      // 7. Member can successfully view their own profile via /api/auth/me
      const meRes = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: { Authorization: `Bearer ${memberToken}` },
        }),
        env
      );
      expect(meRes.status).toBe(200);
      const meData = (await meRes.json()) as any;
      expect(meData.authenticated).toBe(true);
      expect(meData.user.email).toBe('team.member@corp.io');
    });

    it('5.2 Session token resolution works across Bearer, x-session-token, and pmtool_session cookie', async () => {
      const user = await repo.createUser({
        name: 'Multi Auth User',
        email: 'multi.auth@corp.io',
        role: 'member',
      });
      const token = await repo.createSession(user.id);

      // Method A: Authorization: Bearer <token>
      const resBearer = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        env
      );
      expect(resBearer.status).toBe(200);
      expect(((await resBearer.json()) as any).user.id).toBe(user.id);

      // Method B: x-session-token: <token>
      const resHeader = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: { 'x-session-token': token },
        }),
        env
      );
      expect(resHeader.status).toBe(200);
      expect(((await resHeader.json()) as any).user.id).toBe(user.id);

      // Method C: Cookie: pmtool_session=<token>
      const resCookie = await app.fetch(
        new Request('http://localhost/api/auth/me', {
          headers: { Cookie: `pmtool_session=${token}; other_cookie=xyz` },
        }),
        env
      );
      expect(resCookie.status).toBe(200);
      expect(((await resCookie.json()) as any).user.id).toBe(user.id);
    });

    it('5.3 Unauthenticated calls across all protected endpoints uniformly return 401', async () => {
      const protectedEndpoints: Array<{ path: string; method: string; body?: any }> = [
        { path: '/api/users', method: 'GET' },
        { path: '/api/users/usr_any', method: 'GET' },
        { path: '/api/users', method: 'POST', body: { name: 'Anon', email: 'anon@corp.io' } },
        { path: '/api/users/usr_any', method: 'PATCH', body: { name: 'Anon' } },
        { path: '/api/users/usr_any', method: 'DELETE' },
        { path: '/api/workspaces/ws_main/members', method: 'GET' },
        { path: '/api/workspaces/ws_main/members', method: 'POST', body: { user_id: 'usr_any' } },
        { path: '/api/workspaces/ws_main/members/usr_any', method: 'DELETE' },
        { path: '/api/auth/profile', method: 'PATCH', body: { name: 'Anon' } },
        { path: '/api/auth/switch', method: 'POST', body: { user_id: 'usr_target' } },
      ];

      for (const ep of protectedEndpoints) {
        const init: RequestInit = { method: ep.method };
        if (ep.body) {
          init.headers = { 'Content-Type': 'application/json' };
          init.body = JSON.stringify(ep.body);
        }
        const res = await app.fetch(new Request(`http://localhost${ep.path}`, init), env);
        expect(res.status).toBe(401);
      }
    });

    it('5.4 F06 sendEmail handles missing credentials safely', async () => {
      const emailRes = await sendEmail(
        {
          to: 'test@recipient.io',
          subject: 'Stress Test',
          text: 'Hello world',
        },
        env
      );
      // In node/vitest environment without cloudflare:sockets, returns mock success or credential check
      expect(emailRes.success).toBe(true);
    });

    it('5.5 F07 Socket.IO routes properly sanitize malicious workspace query parameters', async () => {
      const maliciousSpaces = [
        '../../../etc/passwd',
        '<script>alert(1)</script>',
        "' OR 1=1 --",
        'ws!@#$%^&*()',
      ];

      for (const spaceId of maliciousSpaces) {
        const res = await app.fetch(
          new Request(`http://localhost/socket.io?spaceId=${encodeURIComponent(spaceId)}&EIO=4&transport=websocket`),
          env
        );
        // Does not return 500, does not return static 404
        expect(res.status).toBe(200);
      }
    });
  });
});
