import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';
import { DbRepo } from '../src/db/repo';
import { hashPassword, verifyPassword, resetAuthThrottle } from '../src/utils/security';

describe('PMTool Users, Authentication & RBAC Lifecycle Suite', () => {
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
      APP_NAME: 'PMTool-Test',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
    repo = new DbRepo(env.DB);
    await repo.ensureSchema();
  });

  it('1. Crypto password hashing - hashes and verifies passwords using PBKDF2 with salt', async () => {
    const rawPass = 'SuperSecret123!';
    const hash = await hashPassword(rawPass);
    expect(hash).toContain('$');
    
    const isValid = await verifyPassword(rawPass, hash);
    expect(isValid).toBe(true);

    const isInvalid = await verifyPassword('WrongPassword', hash);
    expect(isInvalid).toBe(false);
  });

  it('2. User Registration & Session Token Generation - grants member access when an admin role is requested', async () => {
    const registerReq = new Request('http://localhost/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Marcus Thorne',
        email: 'marcus@corp.dev',
        password: 'Password123!',
        role: 'admin',
        job_title: 'Change Management Lead',
        department: 'Operations',
      }),
    });

    const res = await app.fetch(registerReq as any, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.user).toBeDefined();
    expect(body.user.name).toBe('Marcus Thorne');
    expect(body.user.email).toBe('marcus@corp.dev');
    expect(body.user.role).toBe('member');
    expect((await repo.getUserByEmail('marcus@corp.dev'))?.role).toBe('member');
    expect(body.user.job_title).toBe('Change Management Lead');
    expect(body.token).toBeDefined();
    expect(body.token.startsWith('ses_')).toBe(true);
    expect(await repo.validateSession(body.token)).toMatchObject({ id: body.user.id, role: 'member' });

    // Duplicate email registration should fail with 409 Conflict
    const dupReq = new Request('http://localhost/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Marcus Thorne',
        email: 'marcus@corp.dev',
        password: 'Password123!',
      }),
    });
    const dupRes = await app.fetch(dupReq as any, env);
    expect(dupRes.status).toBe(409);
  });

  it('3. User Login - authenticates user with email and password, returning session token', async () => {
    // 1. Register first
    await app.fetch(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Sarah Connor',
          email: 'sarah@resistance.ai',
          password: 'CyberdynePass2026',
        }),
      }) as any,
      env
    );

    // 2. Attempt login with correct password
    const loginReq = new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sarah@resistance.ai',
        password: 'CyberdynePass2026',
      }),
    });
    const loginRes = await app.fetch(loginReq as any, env);
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as any;
    expect(loginBody.token).toBeDefined();
    expect(loginBody.user.email).toBe('sarah@resistance.ai');

    // 3. Attempt login with wrong password
    const badLoginReq = new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sarah@resistance.ai',
        password: 'IncorrectPassword',
      }),
    });
    const badLoginRes = await app.fetch(badLoginReq as any, env);
    expect(badLoginRes.status).toBe(401);
  });

  it('4. Session Token Authentication & Profile (/api/auth/me) - authorizes via Bearer token', async () => {
    // 1. Register user
    const regRes = await app.fetch(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Elena Rostova',
          email: 'elena@enterprise.io',
          password: 'Password999',
          role: 'member',
          job_title: 'Security Auditor',
        }),
      }) as any,
      env
    );
    const { token } = (await regRes.json()) as any;

    // 2. Fetch /api/auth/me with Bearer token
    const meReq = new Request('http://localhost/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const meRes = await app.fetch(meReq as any, env);
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as any;
    expect(meBody.user.email).toBe('elena@enterprise.io');
    expect(meBody.user.jobTitle).toBe('Security Auditor');
    expect(meBody.authProvider).toBe('session-token');

    // 3. Update profile via PATCH /api/auth/profile
    const updateReq = new Request('http://localhost/api/auth/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: 'Elena Rostova-Kowalski',
        job_title: 'Chief Information Security Officer',
      }),
    });
    const updateRes = await app.fetch(updateReq as any, env);
    expect(updateRes.status).toBe(200);
    const updateBody = (await updateRes.json()) as any;
    expect(updateBody.user.name).toBe('Elena Rostova-Kowalski');
    expect(updateBody.user.job_title).toBe('Chief Information Security Officer');
  });

  it.each(['GET', 'POST'])('5. Magic Link Flow - signs in an existing account via %s and rejects token reuse', async (method) => {
    const user = await repo.createUser({ name: 'Magic link user', email: 'magic.user@domain.com', role: 'member' });
    // 1. Generate magic link
    const magicReq = new Request('http://localhost/api/auth/magic-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'magic.user@domain.com' }),
    });
    const magicRes = await app.fetch(magicReq as any, env);
    expect(magicRes.status).toBe(200);
    const magicBody = (await magicRes.json()) as any;
    expect(magicBody.token).toBeDefined();
    expect(magicBody.magicUrl).toContain('/api/auth/verify-magic-link?token=');

    // 2. Verify magic link
    const verifyReq = method === 'GET'
      ? new Request(`http://localhost/api/auth/verify-magic-link?token=${magicBody.token}`)
      : new Request('http://localhost/api/auth/verify-magic-link', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: magicBody.token }),
        });
    const verifyRes = await app.fetch(verifyReq as any, env);
    expect(verifyRes.status).toBe(method === 'GET' ? 302 : 200);
    const cookieHeader = verifyRes.headers.get('set-cookie');
    expect(cookieHeader).toContain('pmtool_session=');
    const session = cookieHeader!.match(/pmtool_session=([^;]+)/)![1];
    expect(await repo.validateSession(session)).toMatchObject({ id: user.id, email: user.email });
    const replay = await app.fetch(new Request('http://localhost/api/auth/verify-magic-link', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: magicBody.token }),
    }), env);
    expect(replay.status).toBe(400);
    expect(replay.headers.get('set-cookie')).toBeNull();
  });

  it('6. Fast Account Switching - allows only super administrators to switch accounts', async () => {
    // Register user A and user B
    const userARes = await app.fetch(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Alice', email: 'alice@lab.ai', password: 'AlicePassword123!' }),
      }) as any,
      env
    );
    expect(userARes.status).toBe(200);
    const userAData = (await userARes.json()) as any;
    const userBRes = await app.fetch(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Bob', email: 'bob@lab.ai', password: 'BobPassword123!' }),
      }) as any,
      env
    );
    expect(userBRes.status).toBe(200);
    const userBData = (await userBRes.json()) as any;

    // Security: anonymous callers must never be able to mint a session for an arbitrary user
    const anonSwitchReq = new Request('http://localhost/api/auth/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userBData.user.id }),
    });
    const anonSwitchRes = await app.fetch(anonSwitchReq as any, env);
    expect(anonSwitchRes.status).toBe(401);
    expect(anonSwitchRes.headers.get('set-cookie')).toBeNull();

    // Ordinary members cannot mint a session for another account.
    const switchReq = new Request('http://localhost/api/auth/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAData.token}` },
      body: JSON.stringify({ user_id: userBData.user.id }),
    });
    const switchRes = await app.fetch(switchReq as any, env);
    expect(switchRes.status).toBe(403);
    expect(switchRes.headers.get('set-cookie')).toBeNull();
    expect(await repo.validateSession(userAData.token)).toMatchObject({ id: userAData.user.id });

    const admin = await repo.createUser({ name: 'Support Administrator', email: 'support.admin@corp.io', role: 'super_admin' });
    const adminToken = await repo.createSession(admin.id);
    const allowedRes = await app.fetch(new Request('http://localhost/api/auth/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ user_id: userBData.user.id }),
    }), env);
    expect(allowedRes.status).toBe(200);
    const switchBody = (await allowedRes.json()) as any;
    expect(switchBody.user.id).toBe(userBData.user.id);
    expect(switchBody.user.name).toBe('Bob');
    expect(switchBody.token).toBeDefined();
    expect(await repo.validateSession(switchBody.token)).toMatchObject({ id: userBData.user.id });
  });

  it('7. User Directory & Aggregated Workload Metrics (/api/users)', async () => {
    // 1. Create a user
    const regRes = await app.fetch(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Task Master',
          email: 'master@pm.io',
          password: 'MasterPassword123!',
          role: 'member',
          job_title: 'Sprint Champion',
        }),
      }) as any,
      env
    );
    expect(regRes.status).toBe(200);
    const { user, token } = (await regRes.json()) as any;

    // 2. Create tasks assigned to Task Master
    const createTaskReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: '[Core] Deliver Feature Alpha',
        assignee_name: 'Task Master',
        status: 'done',
        priority: 'urgent',
      }),
    });
    expect((await app.fetch(createTaskReq as any, env)).status).toBe(200);

    const createTask2Req = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: '[Core] Deliver Feature Beta',
        assignee_name: 'Task Master',
        status: 'in_progress',
        priority: 'high',
      }),
    });
    expect((await app.fetch(createTask2Req as any, env)).status).toBe(200);

    // 3. Query /api/users
    const usersReq = new Request('http://localhost/api/users', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const usersRes = await app.fetch(usersReq as any, env);
    expect(usersRes.status).toBe(200);
    const usersBody = (await usersRes.json()) as any;
    expect(usersBody.users.length).toBeGreaterThan(0);

    const tmUser = usersBody.users.find((u: any) => u.email === 'master@pm.io');
    expect(tmUser).toBeDefined();
    expect(tmUser.metrics.totalTasks).toBe(2);
    expect(tmUser.metrics.completedTasks).toBe(1);
    expect(tmUser.metrics.inProgressTasks).toBe(1);
    expect(tmUser.metrics.completionRate).toBe(50);
  });

  it('8. Workspace RBAC Membership (/api/workspaces/:id/members)', async () => {
    // 1. Create a user
    const regRes = await app.fetch(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Collaborator', email: 'collab@corp.io', password: 'CollaboratorPassword123!' }),
      }) as any,
      env
    );
    expect(regRes.status).toBe(200);
    const { user, token } = (await regRes.json()) as any;
    const owner = await repo.createUser({ name: 'Workspace Owner', email: 'workspace.owner@corp.io', role: 'member' });
    const ownerToken = await repo.createSession(owner.id);
    await repo.createWorkspace('ws_rbac_test', 'Membership test', owner.id, false, false);

    // 2. Add member to workspace ws_rbac_test
    const addMemberReq = new Request('http://localhost/api/workspaces/ws_rbac_test/members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ user_id: user.id, role: 'writer' }),
    });
    const addMemberRes = await app.fetch(addMemberReq as any, env);
    expect(addMemberRes.status).toBe(200);

    // 3. List workspace members
    const listMembersReq = new Request('http://localhost/api/workspaces/ws_rbac_test/members', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const listRes = await app.fetch(listMembersReq as any, env);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as any;
    expect(listBody.members.length).toBe(2);
    expect(listBody.members.find((member: any) => member.user_id === user.id)).toMatchObject({ role: 'writer', user_name: 'Collaborator' });

    // 4. Remove member
    const removeReq = new Request(
      `http://localhost/api/workspaces/ws_rbac_test/members/${user.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const removeRes = await app.fetch(removeReq as any, env);
    expect(removeRes.status).toBe(200);
    expect((await repo.getWorkspaceMembers('ws_rbac_test')).map(member => member.user_id)).not.toContain(user.id);
  });

  it('9. Zero Trust Security - Unauthenticated visitor does NOT fallback to Vlad and receives anonymous guest status', async () => {
    // Completely unauthenticated request (no session, no headers, no cookies)
    const req = new Request('http://localhost/api/auth/me');
    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;

    expect(body.authenticated).toBe(false);
    expect(body.user.id).toBe('usr_anonymous');
    expect(body.user.email).toBe('anonymous@guest.pmtool');
    expect(body.user.name).toBe('Anonymous Guest');
    expect(body.authProvider).toBe('anonymous');
  });

  it('10. Admin Teammate Invites & Claim Flow (/api/users/invite & /api/auth/claim-invite)', async () => {
    const admin = await repo.createUser({ name: 'Admin Lead', email: 'admin@corp.io', role: 'admin' });
    const adminToken = await repo.createSession(admin.id);

    // 2. Admin invites a new teammate
    const inviteReq = new Request('http://localhost/api/users/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        email: 'newhire@corp.io',
        name: 'New Hire',
        role: 'member',
        job_title: 'Full Stack Engineer',
        department: 'Engineering',
      }),
    });
    const inviteRes = await app.fetch(inviteReq as any, env);
    expect(inviteRes.status).toBe(200);
    const inviteData = (await inviteRes.json()) as any;
    expect(inviteData.token).toBeDefined();
    expect(inviteData.token.startsWith('inv_')).toBe(true);
    expect(inviteData.inviteUrl).toContain('/#invite=');

    // 3. List pending invites
    const listInvReq = new Request('http://localhost/api/users/invites', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const listInvRes = await app.fetch(listInvReq as any, env);
    expect(listInvRes.status).toBe(200);
    const listInvData = (await listInvRes.json()) as any;
    expect(listInvData.invites.length).toBeGreaterThan(0);
    expect(listInvData.invites.some((inv: any) => inv.email === 'newhire@corp.io')).toBe(true);

    // 4. Peek invite publicly
    const peekReq = new Request(`http://localhost/api/auth/invite/${inviteData.token}`);
    const peekRes = await app.fetch(peekReq as any, env);
    expect(peekRes.status).toBe(200);
    const peekData = (await peekRes.json()) as any;
    expect(peekData.invite.email).toBe('newhire@corp.io');
    expect(peekData.invite.role).toBe('writer');

    // 5. Claim invite
    const claimReq = new Request('http://localhost/api/auth/claim-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: inviteData.token,
        name: 'New Hire Engineer',
        password: 'SecurePassword2026!',
        job_title: 'Full Stack Engineer',
        department: 'Engineering',
      }),
    });
    const claimRes = await app.fetch(claimReq as any, env);
    expect(claimRes.status).toBe(200);
    const claimData = (await claimRes.json()) as any;
    expect(claimData.token).toBeDefined();
    expect(claimData.user.name).toBe('New Hire Engineer');
    expect(claimData.user.email).toBe('newhire@corp.io');

    // 6. Verify newly claimed session with /api/auth/me
    const meReq = new Request('http://localhost/api/auth/me', {
      headers: { Authorization: `Bearer ${claimData.token}` },
    });
    const meRes = await app.fetch(meReq as any, env);
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as any;
    expect(meData.authenticated).toBe(true);
    expect(meData.user.email).toBe('newhire@corp.io');
    expect(meData.user.name).toBe('New Hire Engineer');
  });

  it('11. Designated Super Admin Whitelist (founder@example.com, cofounder@example.com, founder@vollko.example, cofounder@vollko.example)', async () => {
    const adminEmails = [
      { email: 'founder@example.com', expectedName: 'Vlad', expectedTitle: 'Founder' },
      { email: 'cofounder@example.com', expectedName: 'Alice', expectedTitle: 'Founder' },
      { email: 'founder@vollko.example', expectedName: 'Vlad', expectedTitle: 'Founder' },
      { email: 'cofounder@vollko.example', expectedName: 'Alice', expectedTitle: 'Founder' },
    ];

    for (const admin of adminEmails) {
      const req = new Request('http://localhost/api/auth/me', {
        headers: { 'cf-access-authenticated-user-email': admin.email },
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);
      const data = (await res.json()) as any;

      expect(data.authenticated).toBe(true);
      expect(data.user.email).toBe(admin.email);
      expect(data.user.name).toBe(admin.expectedName);
      expect(data.user.role).toBe('super_admin');
      expect(data.user.jobTitle).toBe(admin.expectedTitle);
    }
  });

  it('12. SMTP Password Reset & Recovery Lifecycle', async () => {
    // 1. Request Password Reset for existing user
    const forgotReq = new Request('http://localhost/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'founder@example.com' }),
    });
    const forgotRes = await app.fetch(forgotReq as any, env);
    expect(forgotRes.status).toBe(200);
    const forgotData = (await forgotRes.json()) as any;
    expect(forgotData.success).toBe(true);

    // 2. Generate a valid token directly for reset testing
    const repo = new DbRepo(env.DB);
    const token = await repo.createPasswordResetToken('founder@example.com', 15);

    // 3. Verify Token
    const verifyReq = new Request(`http://localhost/api/auth/verify-reset-token?token=${token}`);
    const verifyRes = await app.fetch(verifyReq as any, env);
    expect(verifyRes.status).toBe(200);
    const verifyData = (await verifyRes.json()) as any;
    expect(verifyData.valid).toBe(true);
    expect(verifyData.email).toBe('founder@example.com');

    // 4. Reset Password with Token
    const resetReq = new Request('http://localhost/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword: 'SuperSecretFounderPass2026!' }),
    });
    const resetRes = await app.fetch(resetReq as any, env);
    expect(resetRes.status).toBe(200);
    const resetData = (await resetRes.json()) as any;
    expect(resetData.success).toBe(true);
    expect(resetData.token).toBeDefined();

    // 5. Test Login with New Password
    const loginReq = new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'founder@example.com', password: 'SuperSecretFounderPass2026!' }),
    });
    const loginRes = await app.fetch(loginReq as any, env);
    expect(loginRes.status).toBe(200);
    const loginData = (await loginRes.json()) as any;
    expect(loginData.success).toBe(true);
    expect(loginData.user.name).toBe('Vlad');
  });

  it('9. API Key Authentication (Hermes Serverless Agent) - authenticates via x-api-key and executes MCP tools', async () => {
    const envWithApiKey = {
      ...env,
      PMTOOL_API_KEY: 'pmk_live_hermes_secret_key_2026',
    };

    // 1. Verify /api/auth/me with x-api-key
    const meReq = new Request('http://localhost/api/auth/me', {
      headers: {
        'x-api-key': 'pmk_live_hermes_secret_key_2026',
        'x-agent-name': 'Hermes Agent',
        'x-agent-email': 'hermes@agent.vollko.example',
      },
    });
    const meRes = await app.fetch(meReq as any, envWithApiKey);
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as any;
    expect(meData.user.name).toBe('Hermes Agent');
    expect(meData.user.email).toBe('hermes@agent.vollko.example');
    expect(meData.authProvider).toBe('api-key');

    // 2. Execute MCP tool call with Bearer API Key
    const wsId = 'ws_hermes_test';
    (env.DB as any)._tables.workspaces.set(wsId, { id: wsId, name: 'Hermes Automation WS', owner_id: 'usr_hermes', is_team: 1, is_public: 1 });

    const mcpReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer pmk_live_hermes_secret_key_2026',
        'x-agent-name': 'Hermes Agent',
        'x-agent-email': 'hermes@agent.vollko.example',
      },
      body: JSON.stringify({
        name: 'create_task',
        arguments: {
          workspaceId: wsId,
          title: '[Hermes] Implement Cloudflare Worker Queue Consumer',
          priority: 'urgent',
          status: 'todo',
          swimlane: 'DevOps & Edge',
        },
      }),
    });
    const mcpRes = await app.fetch(mcpReq as any, envWithApiKey);
    expect(mcpRes.status).toBe(200);
    const mcpData = (await mcpRes.json()) as any;
    expect(mcpData.content[0].text).toContain('Created task');
    expect(mcpData.content[0].text).toContain('URGENT');
  });
});
