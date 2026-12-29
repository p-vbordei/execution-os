import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';
import { DbRepo } from '../src/db/repo';
import { getSmtpConfig } from '../src/email/smtp';
import { hashPassword, verifyPassword, resetAuthThrottle } from '../src/utils/security';
import { ADMIN_USERS_CONFIG } from '../src/auth/access';

describe('Milestone 1 Authentication, Security & RBAC Regression Suite (F01-F07)', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;
  let repo: DbRepo;

  beforeEach(async () => {
    resetAuthThrottle();
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-M1-Regression',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
    repo = new DbRepo(env.DB);
    await repo.ensureSchema();
  });

  // Helper to generate an unsigned test base64url JWT token
  function makeUnsignedJwt(payload: Record<string, any>): string {
    const header = { alg: 'RS256', typ: 'JWT', kid: 'test-key' };
    const encHeader = btoa(JSON.stringify(header)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const encPayload = btoa(JSON.stringify(payload)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const encSig = btoa('dummy-signature').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    return `${encHeader}.${encPayload}.${encSig}`;
  }

  // =========================================================================
  // F01: Cloudflare Access SSO Header Authentication Bypass (access.ts)
  // =========================================================================
  describe('F01: Cloudflare Access SSO Header Security', () => {
    it('F01-1: In production with CF_ACCESS_AUD, rejects raw cf-access-authenticated-user-email without valid JWT assertion', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_security_boundary_xyz999',
      };

      // Attacker attempts to spoof founder identity via header only
      const spoofReq = new Request('http://localhost/api/auth/me', {
        headers: {
          'cf-access-authenticated-user-email': 'founder@example.com',
          'x-user-name': 'Spoofed Vlad',
        },
      });

      const res = await app.fetch(spoofReq as any, prodEnv);
      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data.authenticated).toBe(false);
      expect(data.user.id).toBe('usr_anonymous');
      expect(data.user.role).toBeUndefined();

      // Protected endpoint /api/users rejects the spoofed request with 401
      const usersReq = new Request('http://localhost/api/users', {
        headers: {
          'cf-access-authenticated-user-email': 'founder@example.com',
        },
      });
      const usersRes = await app.fetch(usersReq as any, prodEnv);
      expect(usersRes.status).toBe(401);
    });

    it('F01-2: In production with CF_ACCESS_AUD, rejects request when header email does not match verified JWT email', async () => {
      const prodEnv: Env = {
        ...env,
        ENVIRONMENT: 'production',
        CF_ACCESS_AUD: 'aud_prod_security_boundary_xyz999',
      };

      // JWT asserting user@legit.com
      const token = makeUnsignedJwt({
        aud: ['aud_prod_security_boundary_xyz999'],
        iss: 'https://testteam.cloudflareaccess.com',
        email: 'legit@corp.io',
        exp: Math.floor(Date.now() / 1000) + 3600,
        nbf: Math.floor(Date.now() / 1000) - 10,
      });

      // But attacker tries to inject cf-access-authenticated-user-email: founder@example.com
      const tamperReq = new Request('http://localhost/api/auth/me', {
        headers: {
          'cf-access-jwt-assertion': token,
          'cf-access-authenticated-user-email': 'founder@example.com',
        },
      });

      const res = await app.fetch(tamperReq as any, prodEnv);
      const data = (await res.json()) as any;
      // Should reject and fallback to anonymous
      expect(data.authenticated).toBe(false);
      expect(data.user.id).toBe('usr_anonymous');
    });

    it('F01-3: Non-production development/test mode preserves backward compatible SSO header behavior', async () => {
      // In ENVIRONMENT: 'test' without CF_ACCESS_AUD
      const devReq = new Request('http://localhost/api/auth/me', {
        headers: {
          'cf-access-authenticated-user-email': 'founder@example.com',
        },
      });

      const res = await app.fetch(devReq as any, env);
      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data.authenticated).toBe(true);
      expect(data.user.email).toBe('founder@example.com');
      expect(data.user.role).toBe('super_admin');
    });
  });

  // =========================================================================
  // F02: Unauthenticated Account Takeover on /api/auth/login (index.ts)
  // =========================================================================
  describe('F02: Unauthenticated Account Takeover Prevention on /api/auth/login', () => {
    it('F02-1: Rejects unauthenticated password set attempts for accounts with null password_hash', async () => {
      // Create user without password (e.g. invited user)
      const invitedUser = await repo.createUser({
        name: 'Invited Teammate',
        email: 'teammate@company.org',
        role: 'member',
        password_hash: undefined,
      });
      expect(invitedUser.password_hash).toBeUndefined();

      const unknownRes = await app.fetch(new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'unknown_teammate@company.org', password: 'AttackerPassword123!' }),
      }), env);
      expect(unknownRes.status).toBe(401);
      const unknownBody = await unknownRes.json();

      // Attacker attempts to take over the account by sending an arbitrary password
      const attackReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'teammate@company.org',
          password: 'AttackerPassword123!',
        }),
      });

      const res = await app.fetch(attackReq as any, env);
      expect(res.status).toBe(401);
      const body = (await res.json()) as any;
      expect(body).toEqual(unknownBody);
      expect(body.error).toEqual(expect.any(String));
      expect(res.headers.get('set-cookie')).toBeNull();

      // Verify account password was NOT changed in DB
      const freshUser = await repo.getUserByEmail('teammate@company.org');
      expect(freshUser?.password_hash).toBeNull();
    });

    it('F02-2: Rejects password set with invalid or mismatched invite token', async () => {
      await repo.createUser({
        name: 'Invited Teammate 2',
        email: 'teammate2@company.org',
        role: 'member',
        password_hash: undefined,
      });

      // Token for a different user
      const otherToken = await repo.createInvite('other@company.org', 'ws_main', 'writer');

      const wrongTokenReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'teammate2@company.org',
          password: 'ValidPassword123!',
          inviteToken: otherToken,
        }),
      });

      const res = await app.fetch(wrongTokenReq as any, env);
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body).toEqual({ error: expect.any(String) });
      expect(res.headers.get('set-cookie')).toBeNull();
      expect((await repo.getUserByEmail('teammate2@company.org'))?.password_hash).toBeNull();
    });

    it('F02-3: Successfully sets password and logs in when valid inviteToken is provided', async () => {
      const email = 'invited_active@company.org';
      await repo.createUser({
        name: 'Active Invitee',
        email,
        role: 'member',
        password_hash: undefined,
      });

      const inviteToken = await repo.createInvite(email, 'ws_main', 'writer');

      const loginReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: 'LegitimatePassword123!',
          inviteToken,
        }),
      });

      const res = await app.fetch(loginReq as any, env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.token).toBeDefined();

      // Subsequent login with new password succeeds normally without token
      const normalLoginReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: 'LegitimatePassword123!',
        }),
      });

      const normalRes = await app.fetch(normalLoginReq as any, env);
      expect(normalRes.status).toBe(200);

      // Subsequent login with wrong password fails
      const badPassReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: 'WrongPassword123!',
        }),
      });

      const badRes = await app.fetch(badPassReq as any, env);
      expect(badRes.status).toBe(401);
    });

    it('F02-4: Successfully sets password and logs in when valid resetToken is provided', async () => {
      const email = 'reset_user@company.org';
      await repo.createUser({
        name: 'Reset User',
        email,
        role: 'member',
        password_hash: undefined,
      });

      const resetToken = await repo.createPasswordResetToken(email);

      const loginReq = new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: 'ResetPassword123!',
          resetToken,
        }),
      });

      const res = await app.fetch(loginReq as any, env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.token).toBeDefined();
    });
  });

  // =========================================================================
  // F03: User Management RBAC Flaws (index.ts)
  // =========================================================================
  describe('F03: User Management RBAC Enforcements (/api/users)', () => {
    let superAdminToken: string;
    let superAdminId: string;
    let adminToken: string;
    let memberToken: string;
    let memberId: string;
    let adminId: string;

    beforeEach(async () => {
      // 1. Super Admin
      const sa = await repo.createUser({
        name: 'Super Admin',
        email: 'founder@vollko.example',
        role: 'super_admin',
        password_hash: await hashPassword('Pass123!'),
      });
      superAdminId = sa.id;
      superAdminToken = await repo.createSession(sa.id);

      // 2. Admin
      const adm = await repo.createUser({
        name: 'Team Admin',
        email: 'admin@vollko.example',
        role: 'admin',
        password_hash: await hashPassword('Pass123!'),
      });
      adminId = adm.id;
      adminToken = await repo.createSession(adm.id);

      // 3. Regular Member
      const mem = await repo.createUser({
        name: 'Standard Member',
        email: 'member@vollko.example',
        role: 'member',
        password_hash: await hashPassword('Pass123!'),
      });
      memberId = mem.id;
      memberToken = await repo.createSession(mem.id);
    });

    it('F03-1: POST /api/users - regular member cannot create users (403)', async () => {
      const req = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
        body: JSON.stringify({ name: 'New User', email: 'new@vollko.example', role: 'member' }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
    });

    it('F03-2: POST /api/users - admin cannot create admin or super_admin users (403)', async () => {
      // Admin trying to create admin
      const reqAdmin = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Rogue Admin', email: 'rogue_admin@vollko.example', role: 'admin' }),
      });
      const resAdmin = await app.fetch(reqAdmin as any, env);
      expect(resAdmin.status).toBe(403);

      // Admin trying to create super_admin
      const reqSA = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Rogue SA', email: 'rogue_sa@vollko.example', role: 'super_admin' }),
      });
      const resSA = await app.fetch(reqSA as any, env);
      expect(resSA.status).toBe(403);
    });

    it('F03-3: POST /api/users - admin can create regular member; super_admin can create admin or super_admin', async () => {
      // Admin creates member
      const admCreateReq = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Valid Member', email: 'valid_member@vollko.example', role: 'member' }),
      });
      const admRes = await app.fetch(admCreateReq as any, env);
      expect(admRes.status).toBe(200);

      // Super admin creates admin
      const saCreateAdminReq = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        body: JSON.stringify({ name: 'New Admin', email: 'new_admin@vollko.example', role: 'admin' }),
      });
      const saRes1 = await app.fetch(saCreateAdminReq as any, env);
      expect(saRes1.status).toBe(200);

      // Super admin creates super_admin
      const saCreateSAReq = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        body: JSON.stringify({ name: 'New SA', email: 'new_sa@vollko.example', role: 'super_admin' }),
      });
      const saRes2 = await app.fetch(saCreateSAReq as any, env);
      expect(saRes2.status).toBe(200);
    });

    it('F03-4: PATCH /api/users/:id - regular user cannot self-escalate role or modify other users', async () => {
      // Self-escalate
      const selfEscalateReq = new Request(`http://localhost/api/users/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
        body: JSON.stringify({ role: 'super_admin' }),
      });
      const escRes = await app.fetch(selfEscalateReq as any, env);
      expect(escRes.status).toBe(403);

      // Modify other user
      const crossModReq = new Request(`http://localhost/api/users/${adminId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
        body: JSON.stringify({ name: 'Compromised Name' }),
      });
      const crossRes = await app.fetch(crossModReq as any, env);
      expect(crossRes.status).toBe(403);

      // Reset another user's password
      const crossPassReq = new Request(`http://localhost/api/users/${adminId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${memberToken}` },
        body: JSON.stringify({ password: 'HackedPassword123!' }),
      });
      const passRes = await app.fetch(crossPassReq as any, env);
      expect(passRes.status).toBe(403);
    });

    it('F03-5: PATCH /api/users/:id - admin cannot modify super_admin or grant super_admin role', async () => {
      const saUser = await repo.getUserByEmail('founder@vollko.example');

      // Admin modifying super_admin
      const patchSAReq = new Request(`http://localhost/api/users/${saUser?.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Admin Changed SA' }),
      });
      const patchSARes = await app.fetch(patchSAReq as any, env);
      expect(patchSARes.status).toBe(403);

      // Admin granting super_admin to a member
      const grantSAReq = new Request(`http://localhost/api/users/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ role: 'super_admin' }),
      });
      const grantSARes = await app.fetch(grantSAReq as any, env);
      expect(grantSARes.status).toBe(403);
    });

    it('F03-6: DELETE /api/users/:id - protects usr_founder and prevents deleting last super_admin', async () => {
      // 1. Create usr_founder
      fakeDb._tables.users.set('usr_founder', {
        id: 'usr_founder',
        name: 'Founder User',
        email: 'founder@vollko.example',
        role: 'super_admin',
        created_at: new Date().toISOString(),
        status: 'active',
      });

      const founderDelReq = new Request(`http://localhost/api/users/usr_founder`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const founderDelRes = await app.fetch(founderDelReq as any, env);
      expect(founderDelRes.status).toBe(403);
      expect((await founderDelRes.json() as any).error).toContain('Cannot delete founder account');

      // 2. Member trying to delete another user
      const memberDelReq = new Request(`http://localhost/api/users/${adminId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${memberToken}` },
      });
      const memberDelRes = await app.fetch(memberDelReq as any, env);
      expect(memberDelRes.status).toBe(403);

      // 3. User can delete own account
      const selfDelReq = new Request(`http://localhost/api/users/${memberId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${memberToken}` },
      });
      const selfDelRes = await app.fetch(selfDelReq as any, env);
      expect(selfDelRes.status).toBe(200);

      // 4. Deleting the last super_admin is prevented
      for (const [id, u] of Array.from(fakeDb._tables.users.entries())) {
        if (id !== superAdminId) {
          const cfg = (ADMIN_USERS_CONFIG as any)[u.email?.toLowerCase()];
          if (cfg?.role === 'super_admin' || u.role === 'super_admin') {
            fakeDb._tables.users.delete(id);
          }
        }
      }

      const lastSADelReq = new Request(`http://localhost/api/users/${superAdminId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const lastSADelRes = await app.fetch(lastSADelReq as any, env);
      expect(lastSADelRes.status).toBe(403);
      expect((await lastSADelRes.json() as any).error).toContain('Cannot delete the last super_admin account');

      // 5. When multiple super_admins exist, super_admin can delete another super_admin
      const secondSA = await repo.createUser({
        name: 'Secondary Super Admin',
        email: 'secondary_sa@vollko.example',
        role: 'super_admin',
      });
      const delSecondReq = new Request(`http://localhost/api/users/${secondSA.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const delSecondRes = await app.fetch(delSecondReq as any, env);
      expect(delSecondRes.status).toBe(200);
    });
  });

  // =========================================================================
  // F04: Workspace Member Management Auth (index.ts)
  // =========================================================================
  describe('F04: Workspace Member Management Authentication & Authorization', () => {
    let wsOwnerToken: string;
    let wsOwnerId: string;
    let writerToken: string;
    let writerId: string;
    let targetUserId: string;

    beforeEach(async () => {
      // Create owner
      const owner = await repo.createUser({
        name: 'Workspace Owner',
        email: 'ws_owner@vollko.example',
        role: 'member',
      });
      wsOwnerId = owner.id;
      wsOwnerToken = await repo.createSession(owner.id);

      // Create writer
      const writer = await repo.createUser({
        name: 'Workspace Writer',
        email: 'ws_writer@vollko.example',
        role: 'member',
      });
      writerId = writer.id;
      writerToken = await repo.createSession(writer.id);

      // Target user to add/remove
      const target = await repo.createUser({
        name: 'Target Collab',
        email: 'target_collab@vollko.example',
        role: 'member',
      });
      targetUserId = target.id;

      // Seed workspace and membership
      fakeDb._tables.workspaces.set('ws_secure_test', {
        id: 'ws_secure_test',
        name: 'Secure WS',
        owner_id: wsOwnerId,
        is_team: 1,
        is_public: 0,
        created_at: new Date().toISOString(),
      });
      fakeDb._tables.workspaceMembers.set(`ws_secure_test:${wsOwnerId}`, {
        workspace_id: 'ws_secure_test',
        user_id: wsOwnerId,
        role: 'owner',
        created_at: new Date().toISOString(),
      });
      fakeDb._tables.workspaceMembers.set(`ws_secure_test:${writerId}`, {
        workspace_id: 'ws_secure_test',
        user_id: writerId,
        role: 'writer',
        created_at: new Date().toISOString(),
      });
    });

    it('F04-1: Rejects unauthenticated requests with 401 across all member endpoints', async () => {
      // GET
      const getRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_secure_test/members'), env);
      expect(getRes.status).toBe(401);

      // POST
      const postRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_secure_test/members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: targetUserId, role: 'writer' }),
        }),
        env
      );
      expect(postRes.status).toBe(401);

      // DELETE
      const delRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_secure_test/members/${targetUserId}`, { method: 'DELETE' }),
        env
      );
      expect(delRes.status).toBe(401);
    });

    it('F04-2: Rejects invalid workspace roles with 400', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_secure_test/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wsOwnerToken}` },
        body: JSON.stringify({ user_id: targetUserId, role: 'super_hacker' }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      expect((await res.json() as any).error).toContain('Invalid workspace role');
    });

    it('F04-3: Regular workspace member (writer) cannot add or remove other members (403)', async () => {
      // Writer adding third party
      const addReq = new Request('http://localhost/api/workspaces/ws_secure_test/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${writerToken}` },
        body: JSON.stringify({ user_id: targetUserId, role: 'writer' }),
      });
      const addRes = await app.fetch(addReq as any, env);
      expect(addRes.status).toBe(403);

      // Writer deleting owner
      const delReq = new Request(`http://localhost/api/workspaces/ws_secure_test/members/${wsOwnerId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${writerToken}` },
      });
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(403);
    });

    it('F04-4: Workspace owner can manage members; members can leave workspace', async () => {
      // Owner adds target user as reader
      const addReq = new Request('http://localhost/api/workspaces/ws_secure_test/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wsOwnerToken}` },
        body: JSON.stringify({ user_id: targetUserId, role: 'reader' }),
      });
      const addRes = await app.fetch(addReq as any, env);
      expect(addRes.status).toBe(200);

      // Target user can view members
      const targetToken = await repo.createSession(targetUserId);
      const listRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_secure_test/members', {
          headers: { Authorization: `Bearer ${targetToken}` },
        }),
        env
      );
      expect(listRes.status).toBe(200);
      const listData = (await listRes.json()) as any;
      expect(listData.members.length).toBe(3);

      // Target user can remove themselves (leave workspace)
      const leaveRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_secure_test/members/${targetUserId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${targetToken}` },
        }),
        env
      );
      expect(leaveRes.status).toBe(200);
    });
  });

  // =========================================================================
  // F05: Anonymous Access to Profile Patch (index.ts)
  // =========================================================================
  describe('F05: Anonymous Access Blocked on PATCH /api/auth/profile', () => {
    it('F05-1: Rejects anonymous / unauthenticated calls with 401', async () => {
      const unauthReq = new Request('http://localhost/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Anonymous Hacker Name' }),
      });

      const res = await app.fetch(unauthReq as any, env);
      expect(res.status).toBe(401);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Unauthorized');
    });

    it('F05-2: Authenticated user can patch their profile successfully', async () => {
      const user = await repo.createUser({
        name: 'Original Profile',
        email: 'profile_test@vollko.example',
        role: 'member',
      });
      const token = await repo.createSession(user.id);

      const patchReq = new Request('http://localhost/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: 'Updated Profile Name', job_title: 'Staff Architect' }),
      });

      const res = await app.fetch(patchReq as any, env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.user.name).toBe('Updated Profile Name');
      expect(body.user.job_title).toBe('Staff Architect');
    });
  });

  // =========================================================================
  // F06: Hardcoded Plaintext SMTP Password (smtp.ts)
  // =========================================================================
  describe('F06: Secure SMTP Environment Configuration', () => {
    it('F06-1: getSmtpConfig returns secure defaults without plaintext credentials or zoho host', () => {
      const cfg = getSmtpConfig({} as any);
      expect(cfg.host).toBe('localhost');
      expect(cfg.user).toBe('');
      expect(cfg.pass).toBe('');
      expect(cfg.fromAddr).toBe('noreply@vollko.example');
      expect(cfg.host).not.toContain('zoho');
      expect(cfg.pass).not.toContain('xiies');
    });

    it('F06-2: getSmtpConfig correctly binds custom environment settings', () => {
      const customEnv: Env = {
        ...env,
        SMTP_HOST: 'smtp.sendgrid.net',
        SMTP_PORT: 465,
        SMTP_USER: 'apikey',
        SMTP_PASS: 'SG.super_secret_api_key_123',
        SMTP_FROM_NAME: 'Custom PMTool',
        SMTP_FROM_ADDR: 'notify@custom.io',
        SMTP_SECURE: 'true',
      };

      const cfg = getSmtpConfig(customEnv);
      expect(cfg.host).toBe('smtp.sendgrid.net');
      expect(cfg.port).toBe(465);
      expect(cfg.user).toBe('apikey');
      expect(cfg.pass).toBe('SG.super_secret_api_key_123');
      expect(cfg.fromName).toBe('Custom PMTool');
      expect(cfg.fromAddr).toBe('notify@custom.io');
      expect(cfg.secure).toBe(true);
    });
  });

  // =========================================================================
  // F07: Socket.IO Route Pattern Matching (index.ts)
  // =========================================================================
  describe('F07: Socket.IO Route Pattern Matching without Trailing Slash', () => {
    it('F07-1: Matches /socket.io without trailing slash and routes to forwardToSyncDO', async () => {
      const handshakeReq = new Request('http://localhost/socket.io?spaceId=ws_main&EIO=4&transport=websocket', {
        headers: {
          'x-user-email': 'founder@vollko.example',
        },
      });

      const res = await app.fetch(handshakeReq as any, env);
      // The request routes to forwardToSyncDO and invokes stub.fetch on the Fake DO
      // It does NOT return 404 and does NOT return the static asset fallback index.html
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).not.toContain('<!DOCTYPE html>');
    });

    it('F07-2: Matches /socket.io/* and routes to forwardToSyncDO', async () => {
      const pollingReq = new Request('http://localhost/socket.io/?spaceId=ws_main&EIO=4&transport=polling', {
        headers: {
          'x-user-email': 'founder@vollko.example',
        },
      });

      const res = await app.fetch(pollingReq as any, env);
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).not.toContain('<!DOCTYPE html>');
    });
  });
});
