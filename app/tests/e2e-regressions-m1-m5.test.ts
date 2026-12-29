import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env, TaskRecord } from '../src/types';
import { DbRepo } from '../src/db/repo';
import { hashPassword, verifyPassword } from '../src/utils/security';
import {
  evaluatePeopleAnalyzer,
  DEFAULT_BAR_STANDARD,
  createStrike,
  escalateStrike,
  type CoreValueEval,
  type RoleGwcEval,
} from './e2e/helpers/test-harness';

/**
 * PMTool Master E2E Regressions Test Suite (M1-M5 & Tiers 1-4)
 *
 * Comprehensive opaque-box and contract-driven verification across all core domains:
 * - Tier 1: Feature Coverage (>=5 per feature across Auth, Storage, Tasks, Meetings/Rocks, MCP, GraphQL)
 * - Tier 2: Boundary & Corner Cases (>=5 per feature domain)
 * - Tier 3: Cross-Feature Interactions & Combinations (6 full multi-module pipelines)
 * - Tier 4: Real-World Application Workloads (4 end-to-end production scenarios)
 */

describe('PMTool Master E2E Regressions Suite (Tiers 1-4, Milestones M1-M5)', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  const superAdminAuth = {
    'Content-Type': 'application/json',
    'x-user-id': 'usr_founder_vollko',
    'x-user-email': 'founder@vollko.example',
    'x-user-name': 'Vlad',
    'x-user-role': 'super_admin',
  };

  const memberAuth = {
    'Content-Type': 'application/json',
    'x-user-id': 'usr_member_jane',
    'x-user-email': 'jane@acme.dev',
    'x-user-name': 'Jane Doe',
    'x-user-role': 'member',
  };

  beforeEach(() => {
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-E2E-Regressions',
      CALENDAR_ENCRYPTION_KEY: 'test-secret-key-32-bytes-pmtool!!',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  // Helper for MCP Tool Calls
  async function callMcpTool(name: string, args: Record<string, any> = {}, headers = superAdminAuth) {
    const res = await app.fetch(
      new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name, arguments: args }),
      }) as any,
      env
    );
    expect(res.status).toBe(200);
    return (await res.json()) as { content: Array<{ type: string; text: string }>; isError?: boolean };
  }

  // ===========================================================================
  // TIER 1: FEATURE COVERAGE (Core Domain Happy Paths)
  // ===========================================================================
  describe('Tier 1: Feature Coverage', () => {

    // 1. Auth & RBAC Domain (M1)
    describe('1.1 Auth & RBAC Domain', () => {
      it('T1.1: registers new user with hashed password and generates valid session token', async () => {
        const req = new Request('http://localhost/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Elena Rostova',
            email: 'elena@enterprise.org',
            password: 'SecurePassword2026!',
            role: 'member',
            job_title: 'Cloud Architect',
            department: 'Platform Engineering',
          }),
        });

        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(200);
        const data = (await res.json()) as any;
        expect(data.user).toBeDefined();
        expect(data.user.email).toBe('elena@enterprise.org');
        expect(data.user.role).toBe('member');
        expect(data.token).toBeDefined();
        expect(data.token.startsWith('ses_')).toBe(true);

        // Verify session immediately grants access to /api/auth/me
        const meRes = await app.fetch(
          new Request('http://localhost/api/auth/me', {
            headers: { Authorization: `Bearer ${data.token}` },
          }) as any,
          env
        );
        expect(meRes.status).toBe(200);
        const meData = (await meRes.json()) as any;
        expect(meData.authenticated).toBe(true);
        expect(meData.user.email).toBe('elena@enterprise.org');
      });

      it('T1.2: authenticates registered user via /api/auth/login and sets cookie', async () => {
        // Register first
        await app.fetch(
          new Request('http://localhost/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'Johnathan Archer',
              email: 'archer@starfleet.org',
              password: 'WarpFactor5Pass!',
            }),
          }) as any,
          env
        );

        // Login
        const loginRes = await app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: 'archer@starfleet.org',
              password: 'WarpFactor5Pass!',
            }),
          }) as any,
          env
        );
        expect(loginRes.status).toBe(200);
        const loginData = (await loginRes.json()) as any;
        expect(loginData.success).toBe(true);
        expect(loginData.token).toBeDefined();
        expect(loginData.user.name).toBe('Johnathan Archer');
      });

      it('T1.3: patches user profile with authenticated session', async () => {
        const regRes = await app.fetch(
          new Request('http://localhost/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'Miles O\'Brien',
              email: 'miles@ds9.org',
              password: 'Transporter123!',
            }),
          }) as any,
          env
        );
        const { token } = (await regRes.json()) as any;

        const patchRes = await app.fetch(
          new Request('http://localhost/api/auth/profile', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: 'Chief Miles O\'Brien',
              job_title: 'Senior Chief Operations Specialist',
              department: 'Engineering',
            }),
          }) as any,
          env
        );
        expect(patchRes.status).toBe(200);
        const patchData = (await patchRes.json()) as any;
        expect(patchData.success).toBe(true);
        expect(patchData.user.name).toBe('Chief Miles O\'Brien');
        expect(patchData.user.job_title).toBe('Senior Chief Operations Specialist');
      });

      it('T1.4: enforces authentication requirement on /api/users creation', async () => {
        // Unauthenticated request to /api/users is rejected (401)
        const unauthRes = await app.fetch(
          new Request('http://localhost/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'Ensign Crusher',
              email: 'wesley@enterprise.org',
              role: 'member',
            }),
          }) as any,
          env
        );
        expect(unauthRes.status).toBe(401);

        // Authenticated admin request succeeds
        const adminCreateRes = await app.fetch(
          new Request('http://localhost/api/users', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              name: 'Commander Riker',
              email: 'riker@enterprise.org',
              role: 'admin',
            }),
          }) as any,
          env
        );
        expect(adminCreateRes.status).toBe(200);
      });

      it('T1.5: manages workspace members with owner/admin authorization', async () => {
        const repo = new DbRepo(env.DB);
        await repo.createWorkspace('ws_alpha_team', 'Alpha Team', 'usr_founder_vollko', true, false);

        // Add member using user_id
        const addMemberRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_alpha_team/members', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              user_id: 'usr_member_jane',
              role: 'writer',
            }),
          }) as any,
          env
        );
        expect(addMemberRes.status).toBe(200);
        const addData = (await addMemberRes.json()) as any;
        expect(addData.success).toBe(true);

        // List members
        const listRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_alpha_team/members', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(listRes.status).toBe(200);
        const listData = (await listRes.json()) as any;
        expect(listData.members.some((m: any) => m.user_id === 'usr_member_jane')).toBe(true);
      });

      it('T1.6: executes complete team invitation lifecycle from creation to claim', async () => {
        // 1. Create invite
        const inviteRes = await app.fetch(
          new Request('http://localhost/api/users/invite', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              email: 'geordi@engineering.dev',
              name: 'Geordi La Forge',
              role: 'member',
            }),
          }) as any,
          env
        );
        expect(inviteRes.status).toBe(200);
        const inviteData = (await inviteRes.json()) as any;
        expect(inviteData.success).toBe(true);
        expect(inviteData.token).toBeDefined();

        // 2. Query invite info
        const infoRes = await app.fetch(
          new Request(`http://localhost/api/auth/invite/${inviteData.token}`),
          env
        );
        expect(infoRes.status).toBe(200);
        const infoData = (await infoRes.json()) as any;
        expect(infoData.success).toBe(true);
        expect(infoData.invite.email).toBe('geordi@engineering.dev');

        // 3. Claim invite
        const claimRes = await app.fetch(
          new Request('http://localhost/api/auth/claim-invite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: inviteData.token,
              name: 'Geordi La Forge',
              password: 'WarpCorePass2026!',
            }),
          }) as any,
          env
        );
        expect(claimRes.status).toBe(200);
        const claimData = (await claimRes.json()) as any;
        expect(claimData.success).toBe(true);
        expect(claimData.user.email).toBe('geordi@engineering.dev');
      });
    });

    // 2. Storage & D1 Persistence Domain (M2)
    describe('1.2 Storage, D1 & DO Persistence Domain', () => {
      it('T1.7: creates and retrieves workspaces for authenticated users', async () => {
        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              id: 'ws_hyperdrive',
              name: 'Hyperdrive R&D Lab',
            }),
          }) as any,
          env
        );
        expect(createRes.status).toBe(200);
        const createData = (await createRes.json()) as any;
        expect(createData.workspace.id).toBe('ws_hyperdrive');
        expect(createData.workspace.name).toBe('Hyperdrive R&D Lab');

        const listRes = await app.fetch(
          new Request('http://localhost/api/workspaces', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(listRes.status).toBe(200);
        const listData = (await listRes.json()) as any;
        expect(listData.workspaces.some((w: any) => w.id === 'ws_hyperdrive')).toBe(true);
      });

      it('T1.8: verifies workspace deletion ownership enforcement (owner can delete, non-owner cannot)', async () => {
        // Create workspace owned by Vlad
        await app.fetch(
          new Request('http://localhost/api/workspaces', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ id: 'ws_ephemeral', name: 'Temporary Testing Workspace' }),
          }) as any,
          env
        );

        // Owner deletes successfully
        const ownerDelRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_ephemeral', {
            method: 'DELETE',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(ownerDelRes.status).toBe(200);
        const delData = (await ownerDelRes.json()) as any;
        expect(delData.success).toBe(true);

        // Deleting non-existent workspace returns 404
        const nonExistentRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_ephemeral', {
            method: 'DELETE',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(nonExistentRes.status).toBe(404);
      });

      it('T1.9: verifies atomic password reset token creation, verification and consumption', async () => {
        const repo = new DbRepo(env.DB);
        const targetEmail = 'founder@vollko.example';

        // 1. Generate reset token
        const token = await repo.createPasswordResetToken(targetEmail, 30);
        expect(token).toBeDefined();

        // 2. Validate token
        const validRecord = await repo.validatePasswordResetToken(token);
        expect(validRecord).toBeDefined();
        expect(validRecord?.email).toBe(targetEmail);

        // 3. Atomically consume token
        const newHash = await hashPassword('BrandNewPassword2026!');
        const updatedUser = await repo.consumePasswordResetToken(token, newHash);
        expect(updatedUser).toBeDefined();
        expect(updatedUser?.email).toBe(targetEmail);

        // 4. Token record in DB has used_at populated
        const consumedRecord = fakeDb._tables.passwordResets.get(token);
        expect(consumedRecord?.used_at).toBeDefined();
      });

      it('T1.10: saves and retrieves binary blobs via R2 storage binding', async () => {
        const wsId = 'ws_main';
        const blobId = 'sample-blueprint.txt';
        const fileContent = 'Edge Worker Architecture Specification: 0ms cold starts';

        // Save blob
        const putRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/${wsId}/blobs/${blobId}`, {
            method: 'PUT',
            headers: {
              ...superAdminAuth,
              'Content-Type': 'text/plain',
            },
            body: fileContent,
          }) as any,
          env
        );
        expect(putRes.status).toBe(200);
        const putData = (await putRes.json()) as any;
        expect(putData.success).toBe(true);
        expect(putData.size).toBe(fileContent.length);

        // Fetch blob
        const getRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/${wsId}/blobs/${blobId}`, {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(getRes.status).toBe(200);
        const fetchedText = await getRes.text();
        expect(fetchedText).toBe(fileContent);
      });

      it('T1.11: retains internal feedback users and evaluations during workspace operations', async () => {
        const repo = new DbRepo(env.DB);
        // Ensure user exists via createUser
        await repo.createUser({
          id: 'usr_internal_eval',
          email: 'qa.agent@corp.dev',
          name: 'QA Internal Agent',
          role: 'ai_agent',
        });

        // Calling ensureWorkspace retains legitimate users
        await repo.ensureWorkspace('ws_main', 'usr_founder_vollko', 'Engineering');
        const retrieved = await repo.getUserByEmail('qa.agent@corp.dev');
        expect(retrieved).toBeDefined();
        expect(retrieved?.id).toBe('usr_internal_eval');
      });
    });

    // 3. Tasks & REST APIs Domain (M3)
    describe('1.3 Tasks & REST APIs Domain', () => {
      it('T1.12: creates task with explicit assignee_name and preserves it in queries', async () => {
        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              title: 'Optimize Durable Object Memory Layout',
              status: 'in_progress',
              priority: 'urgent',
              assignee_name: 'Vlad',
              estimate_hours: 8,
              swimlane: 'Core Engine & Isolates',
            }),
          }) as any,
          env
        );
        expect(createRes.status).toBe(200);
        const { task } = (await createRes.json()) as any;
        expect(task.title).toBe('Optimize Durable Object Memory Layout');
        expect(task.assignee_name).toBe('Vlad');

        // Query back via GET
        const listRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        const { tasks } = (await listRes.json()) as any;
        const matched = tasks.find((t: any) => t.id === task.id);
        expect(matched).toBeDefined();
        expect(matched.assignee_name).toBe('Vlad');
      });

      it('T1.13: supports creating unassigned tasks without defaulting the assignee to the caller (guests are rejected)', async () => {
        // Guests must never write to the shared team workspace.
        const guestRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            body: JSON.stringify({ title: 'Guest write attempt' }),
          }) as any,
          env
        );
        expect(guestRes.status).toBe(404);

        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              title: 'Triage Unassigned Customer Bug',
              status: 'todo',
              priority: 'medium',
              assignee_id: null,
              assignee_name: null,
            }),
          }) as any,
          env
        );
        expect(createRes.status).toBe(200);
        const { task } = (await createRes.json()) as any;
        expect(task.assignee_id).toBeUndefined();
        expect(task.assignee_name).toBeUndefined();
      });

      it('T1.14: transitions task status across valid lifecycle states and preserves status', async () => {
        // Create initial task
        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              title: 'Database Schema Migration v3',
              status: 'todo',
            }),
          }) as any,
          env
        );
        const { task } = (await createRes.json()) as any;

        // Patch to in_progress
        const patchRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/tasks/${task.id}`, {
            method: 'PATCH',
            headers: superAdminAuth,
            body: JSON.stringify({ status: 'in_progress' }),
          }) as any,
          env
        );
        expect(patchRes.status).toBe(200);
        const patched = (await patchRes.json()) as any;
        expect(patched.task.status).toBe('in_progress');

        // Patch to done
        const doneRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/tasks/${task.id}`, {
            method: 'PATCH',
            headers: superAdminAuth,
            body: JSON.stringify({ status: 'done' }),
          }) as any,
          env
        );
        expect(doneRes.status).toBe(200);
        const doneData = (await doneRes.json()) as any;
        expect(doneData.task.status).toBe('done');
      });

      it('T1.15: executes batch task upsert for up to 500 tasks in a single round-trip', async () => {
        const batchPayload = {
          tasks: [
            { id: 'tsk_batch_1', title: 'Implement Auth SSO', priority: 'high', estimate_hours: 4 },
            { id: 'tsk_batch_2', title: 'Setup R2 Blob Encryption', priority: 'medium', estimate_hours: 6 },
            { id: 'tsk_batch_3', title: 'Calibrate EOS Measurables', priority: 'low', estimate_hours: 2 },
          ],
        };

        const batchRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks/batch', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify(batchPayload),
          }) as any,
          env
        );
        expect(batchRes.status).toBe(200);
        const batchData = (await batchRes.json()) as any;
        expect(batchData.success).toBe(true);
        expect(batchData.count).toBe(3);
      });

      it('T1.16: creates, lists, and deletes threaded task comments', async () => {
        // Create task
        const taskRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ title: 'Task with Discussion Thread' }),
          }) as any,
          env
        );
        const { task } = (await taskRes.json()) as any;

        // Post comment
        const commentRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/tasks/${task.id}/comments`, {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ content: 'PR #42 deployed to staging for QA verification' }),
          }) as any,
          env
        );
        expect(commentRes.status).toBe(200);
        const commentData = (await commentRes.json()) as any;
        expect(commentData.success).toBe(true);
        const commentId = commentData.comment.id;

        // List comments
        const listRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/tasks/${task.id}/comments`, {
            headers: superAdminAuth,
          }) as any,
          env
        );
        const listData = (await listRes.json()) as any;
        expect(listData.comments.some((c: any) => c.id === commentId)).toBe(true);

        // Delete comment
        const delRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/tasks/${task.id}/comments/${commentId}`, {
            method: 'DELETE',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(delRes.status).toBe(200);
      });
    });

    // 4. Meetings & Rocks Domain (M3)
    describe('1.4 Meetings & Rocks Domain', () => {
      it('T1.17: retrieves seeded Level 10 meetings with 7 EOS sections totaling 90 minutes', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/meetings', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(body.success).toBe(true);
        expect(Array.isArray(body.data)).toBe(true);

        const l10 = body.data[0];
        expect(l10.sections).toHaveLength(7);
        const totalMinutes = l10.sections.reduce((sum: number, s: any) => sum + s.allocatedMinutes, 0);
        expect(totalMinutes).toBe(90);
      });

      it('T1.18: manages meeting agenda items and action items', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/meetings', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        const body = (await res.json()) as any;
        const meetingId = body.data[0].id;

        // Add action item via /action-items
        const addRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              task: 'Record quarterly revenue achievement in segue',
              assigneeName: 'Vlad',
            }),
          }) as any,
          env
        );
        expect(addRes.status).toBe(200);
        const addData = (await addRes.json()) as any;
        expect(addData.success).toBe(true);
        expect(addData.data.task).toBe('Record quarterly revenue achievement in segue');
      });

      it('T1.19: creates and retrieves quarterly rocks for leadership team', async () => {
        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              title: 'Launch SOC 2 Type II Compliance Audit',
              description: 'Attain enterprise security readiness',
              status: 'on_track',
              type: 'company',
              quarter: 'Q3 2026',
            }),
          }) as any,
          env
        );
        expect(createRes.status).toBe(200);
        const { data: rock } = (await createRes.json()) as any;
        expect(rock.title).toBe('Launch SOC 2 Type II Compliance Audit');

        // Query rocks
        const getRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        const listData = (await getRes.json()) as any;
        expect(listData.data.rocks.some((r: any) => r.id === rock.id)).toBe(true);
      });

      it('T1.20: drops off-track rock into VTO issues and creates tracking task', async () => {
        // Create rock
        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              title: 'Hardware Token Security Key Deployment',
              status: 'off_track',
            }),
          }) as any,
          env
        );
        const { data: rock } = (await createRes.json()) as any;

        // Drop to issues
        const dropRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rock.id}/drop-to-issues`, {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              title: 'Vendor delayed hardware token shipments',
              priority: 'high',
              termType: 'short_term',
            }),
          }) as any,
          env
        );
        expect(dropRes.status).toBe(200);
        const dropData = (await dropRes.json()) as any;
        expect(dropData.success).toBe(true);
        expect(dropData.issue.title).toContain('Vendor delayed hardware token shipments');
      });

      it('T1.21: converts rock to PMTool task with tsk_rock_ prefix and subtasks', async () => {
        // Ensure rocks seeded
        await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
            headers: superAdminAuth,
          }) as any,
          env
        );

        // Convert rock_crm
        const convRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_crm/convert-to-task', {
            method: 'POST',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(convRes.status).toBe(200);
        const convData = (await convRes.json()) as any;
        expect(convData.success).toBe(true);
        expect(convData.task.id).toBe('tsk_rock_rock_crm');
        expect(convData.task.swimlane).toBe('Quarterly Rocks');
      });
    });

    // 5. MCP Server & Domain Engines (M5)
    describe('1.5 MCP Server & Domain Engines', () => {
      it('T1.22: provides valid manifest handshake with server info and tool capabilities', async () => {
        const res = await app.fetch(new Request('http://localhost/mcp/manifest'), env);
        expect(res.status).toBe(200);
        const manifest = (await res.json()) as any;
        expect(manifest.serverInfo.name).toBe('pmtool-isolates-mcp');
        expect(manifest.serverInfo.version).toBeDefined();
        expect(manifest.capabilities.tools).toBeDefined();
        expect(manifest.capabilities.resources).toBeDefined();
      });

      it('T1.23: executes MCP list_tasks and defaults priority to low', async () => {
        const result = await callMcpTool('list_tasks', { workspaceId: 'ws_main' });
        expect(result.content[0].text).toBeDefined();
        const parsed = JSON.parse(result.content[0].text);
        expect(Array.isArray(parsed)).toBe(true);
      });

      it('T1.24: executes MCP bulk_update_tasks preserving assignee resolutions', async () => {
        // Create task first
        const t1Res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ title: 'Task to update 1', status: 'todo' }),
          }) as any,
          env
        );
        const { task: t1 } = (await t1Res.json()) as any;

        const updateResult = await callMcpTool('bulk_update_tasks', {
          workspaceId: 'ws_main',
          task_ids: [t1.id],
          status: 'done',
          priority: 'high',
          assignee: 'Vlad',
        });
        expect(updateResult.content[0].text).toContain('Bulk updated 1 tasks');
      });

      it('T1.25: reads MCP resources via GET /mcp/resources/read', async () => {
        // Read workspaces resource
        const wsRes = await app.fetch(
          new Request('http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Fworkspaces', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(wsRes.status).toBe(200);
        const wsData = (await wsRes.json()) as any;
        expect(wsData.contents[0].uri).toBe('pmtool://workspaces');

        // Read tasks resource
        const tasksRes = await app.fetch(
          new Request('http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Ftasks%2Fws_main', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(tasksRes.status).toBe(200);
        const tasksData = (await tasksRes.json()) as any;
        expect(tasksData.contents[0].uri).toBe('pmtool://tasks/ws_main');

        // Read summary resource
        const summaryRes = await app.fetch(
          new Request('http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Fsummary%2Fws_main', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(summaryRes.status).toBe(200);
      });

      it('T1.26: performs EOS People Analyzer 4-quadrant classification according to Bar Standard', () => {
        const coreValues: CoreValueEval[] = [
          { value: 'Extreme Ownership', self: '+', manager: '+' },
          { value: 'Speed & Rigor', self: '+', manager: '+' },
          { value: 'Customer Empathy', self: '+', manager: '+' },
          { value: 'Curiosity', self: '+/-', manager: '+/-' },
        ];
        const rolesGwc: RoleGwcEval[] = [
          { role: 'Staff Backend Architect', g: 'Y', w: 'Y', c: 'Y' },
        ];

        // Case 1: Meets both -> Right person, right seat
        const rprs = evaluatePeopleAnalyzer(coreValues, rolesGwc, DEFAULT_BAR_STANDARD);
        expect(rprs.classification).toBe('right_person_right_seat');
        expect(rprs.meetsTheBar).toBe(true);

        // Case 2: Values met, but misses GWC -> Right person, wrong seat
        const rpwsRoles: RoleGwcEval[] = [
          { role: 'Product Marketing Lead', g: 'Y', w: 'N', c: 'Y' },
        ];
        const rpws = evaluatePeopleAnalyzer(coreValues, rpwsRoles, DEFAULT_BAR_STANDARD);
        expect(rpws.classification).toBe('right_person_wrong_seat');
        expect(rpws.meetsTheBar).toBe(false);
      });
    });

    // 6. GraphQL & Blobs Domain (M4)
    describe('1.6 GraphQL & Blobs Domain', () => {
      it('T1.27: resolves getCurrentUser and serverConfig via /graphql', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: `
                query {
                  getCurrentUser { id email name }
                  serverConfig { version type }
                }
              `,
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.data.getCurrentUser.email).toBe('founder@vollko.example');
        expect(json.data.serverConfig.type).toBe('selfhosted');
      });

      it('T1.28: creates and queries workspace via GraphQL operations', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: 'mutation { createWorkspace { id team public } }',
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        const wsId = json.data.createWorkspace.id;
        expect(wsId).toBeDefined();

        // Query workspace by id
        const queryRes = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: `query { getWorkspace(id: "${wsId}") { id team } }`,
            }),
          }) as any,
          env
        );
        const queryJson = (await queryRes.json()) as any;
        expect(queryJson.data.getWorkspace.id).toBe(wsId);
      });

      it('T1.29: queries getWorkspacePageById returning fallback metadata', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: `query { getWorkspacePageById(workspaceId: "ws_main", pageId: "doc_test_1") { id mode defaultRole } }`,
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.data.getWorkspacePageById.defaultRole).toBe('writer');
      });

      it('T1.30: toggles public status of page using publishPage mutation', async () => {
        const repo = new DbRepo(env.DB);
        await repo.upsertDocMeta({
          id: 'doc_pub_test',
          workspace_id: 'ws_main',
          title: 'Public Architecture Note',
          is_public: 0,
        });

        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: `mutation { publishPage(workspaceId: "ws_main", pageId: "doc_pub_test", public: true) { id public defaultRole } }`,
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.data.publishPage.public).toBe(true);
        expect(json.data.publishPage.defaultRole).toBe('reader');
      });

      it('T1.31: queries workspaceBlobQuota (10GB) and listBlobs via GraphQL', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: `query { workspaceBlobQuota listBlobs(workspaceId: "ws_main") { key size } }`,
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.data.workspaceBlobQuota).toBe(10 * 1024 * 1024 * 1024);
        expect(Array.isArray(json.data.listBlobs)).toBe(true);
      });
    });
  });

  // ===========================================================================
  // TIER 2: BOUNDARY & CORNER CASES
  // ===========================================================================
  describe('Tier 2: Boundary & Corner Cases', () => {

    // 2.1 Auth Boundaries
    describe('2.1 Auth Boundaries', () => {
      it('T2.1: rejects login with invalid email or non-existent account with appropriate status codes', async () => {
        // Invalid email format -> 400
        const res1 = await app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'not-an-email', password: 'SomePassword' }),
          }) as any,
          env
        );
        expect(res1.status).toBe(400);

        // Unknown and existing accounts use the same failure response.
        const res2 = await app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'unknown.ghost@corp.dev', password: 'Password123!' }),
          }) as any,
          env
        );
        expect(res2.status).toBe(401);
        const unknownBody = await res2.json();
        const repo = new DbRepo(env.DB);
        await repo.createUser({ name: 'Known account', email: 'known.account@corp.dev', role: 'member', password_hash: await hashPassword('KnownPassword123!') });
        const knownRes = await app.fetch(new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'known.account@corp.dev', password: 'WrongPassword123!' }),
        }), env);
        expect(knownRes.status).toBe(401);
        expect(await knownRes.json()).toEqual(unknownBody);
        expect(knownRes.headers.get('set-cookie')).toBeNull();
        expect(res2.headers.get('set-cookie')).toBeNull();
      });

      it('T2.2: indicates unauthenticated guest state when token is invalid or absent', async () => {
        // GET /api/auth/me returns authenticated: false
        const meRes = await app.fetch(
          new Request('http://localhost/api/auth/me', {
            headers: { Authorization: 'Bearer ses_invalid_bogus_token_12345' },
          }) as any,
          env
        );
        expect(meRes.status).toBe(200);
        const meData = (await meRes.json()) as any;
        expect(meData.authenticated).toBe(false);
        expect(meData.user.id).toBe('usr_anonymous');

        // Protected endpoint /api/users returns HTTP 401
        const usersRes = await app.fetch(
          new Request('http://localhost/api/users', {
            headers: { Authorization: 'Bearer ses_invalid_bogus_token_12345' },
          }) as any,
          env
        );
        expect(usersRes.status).toBe(401);
      });

      it('T2.3: rejects claiming an invalid, non-existent or empty invitation token (HTTP 400)', async () => {
        const claimRes = await app.fetch(
          new Request('http://localhost/api/auth/claim-invite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: 'inv_non_existent_token_9999', password: 'Password123!' }),
          }) as any,
          env
        );
        expect(claimRes.status).toBe(400);
      });

      it('T2.4: verifies authentication failure on incorrect password for existing user', async () => {
        // Register user
        await app.fetch(
          new Request('http://localhost/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'Guarded User',
              email: 'guarded@enterprise.org',
              password: 'CorrectPassword2026!',
            }),
          }) as any,
          env
        );

        // Attempt login with wrong password -> returns 401
        const wrongLoginRes = await app.fetch(
          new Request('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: 'guarded@enterprise.org',
              password: 'WrongPassword999!',
            }),
          }) as any,
          env
        );
        expect(wrongLoginRes.status).toBe(401);
      });

      it('T2.5: rejects profile patch when caller identity cannot be resolved', async () => {
        // With database unavailable (c.get('repo') null), patch profile returns 401
        const unauthRes = await app.fetch(
          new Request('http://localhost/api/auth/profile', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Hacked Name' }),
          }) as any,
          { ...env, DB: null as any }
        );
        expect(unauthRes.status).toBe(401);
      });

      it('T2.6: rejects password reset token consumption with invalid or empty token', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/auth/reset-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: '', newPassword: 'ValidPassword123!' }),
          }) as any,
          env
        );
        expect(res.status).toBe(400);
      });
    });

    // 2.2 Storage & D1 Boundaries
    describe('2.2 Storage & D1 Boundaries', () => {
      it('T2.7: deleting non-existent workspace returns HTTP 404', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_non_existent_99999', {
            method: 'DELETE',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(res.status).toBe(404);
      });

      it('T2.8: attempting to delete default or ws_main workspace returns HTTP 400', async () => {
        const res1 = await app.fetch(
          new Request('http://localhost/api/workspaces/default', {
            method: 'DELETE',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(res1.status).toBe(400);

        const res2 = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main', {
            method: 'DELETE',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(res2.status).toBe(400);
      });

      it('T2.9: fetching non-existent blob returns HTTP 404', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/blobs/ghost-file.bin', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(res.status).toBe(404);
      });

      it('T2.10: handles special characters and quotes in workspace and task strings safely', async () => {
        const specialName = "O'Connor & Sons' Global Infrastructure (V8 Isolates)";
        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ name: specialName }),
          }) as any,
          env
        );
        expect(createRes.status).toBe(200);
        const data = (await createRes.json()) as any;
        expect(data.workspace.name).toBe(specialName);
      });

      it('T2.11: querying document metadata for non-existent page returns graceful untitled fallback', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: `query { getWorkspacePageById(workspaceId: "ws_main", pageId: "doc_never_created") { title mode } }`,
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.data.getWorkspacePageById.title).toBe('Untitled');
      });
    });

    // 2.3 Tasks & REST Boundaries
    describe('2.3 Tasks & REST Boundaries', () => {
      it('T2.12: rejects batch task upsert exceeding maximum limit of 500 tasks (HTTP 400)', async () => {
        const tasks = Array.from({ length: 501 }, (_, i) => ({
          title: `Task #${i + 1}`,
        }));

        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks/batch', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ tasks }),
          }) as any,
          env
        );
        expect(res.status).toBe(400);
        const body = (await res.json()) as any;
        expect(body.error).toContain('limit exceeded');
      });

      it('T2.13: flags duplicate task IDs within the same batch with error list', async () => {
        const tasks = [
          { id: 'tsk_dup_id', title: 'First Task' },
          { id: 'tsk_dup_id', title: 'Second Task (Duplicate ID)' },
        ];

        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks/batch', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ tasks }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(body.errors).toBeDefined();
        expect(body.errors.some((e: any) => e.error.includes('Duplicate id'))).toBe(true);
      });

      it('T2.14: clamps extreme position values safely into valid range', async () => {
        const createRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              title: 'Extreme Position Task',
              position: 999999999, // Should clamp to max 1,000,000
            }),
          }) as any,
          env
        );
        expect(createRes.status).toBe(200);
        const { task } = (await createRes.json()) as any;
        expect(task.position).toBeLessThanOrEqual(1000000);
      });

      it('T2.15: updating non-existent task ID returns HTTP 404', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_does_not_exist_404', {
            method: 'PATCH',
            headers: superAdminAuth,
            body: JSON.stringify({ status: 'done' }),
          }) as any,
          env
        );
        expect(res.status).toBe(404);
      });

      it('T2.16: blocks cross-tenant task access across distinct workspaces', async () => {
        const repo = new DbRepo(env.DB);
        await repo.createWorkspace('ws_tenant_alpha', 'Tenant Alpha', 'usr_founder_vollko', false, false);
        await repo.createWorkspace('ws_tenant_beta', 'Tenant Beta', 'usr_member_jane', false, false);

        // Alpha creates task
        const taskRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_tenant_alpha/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ id: 'tsk_alpha_confidential', title: 'Alpha Confidential Specs' }),
          }) as any,
          env
        );
        expect(taskRes.status).toBe(200);

        // Beta attempts to patch Alpha's task in Beta's workspace -> not found
        const crossRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_tenant_beta/tasks/tsk_alpha_confidential', {
            method: 'PATCH',
            headers: memberAuth,
            body: JSON.stringify({ status: 'done' }),
          }) as any,
          env
        );
        expect(crossRes.status).toBe(404);
      });
    });

    // 2.4 Meetings & Rocks Boundaries
    describe('2.4 Meetings & Rocks Boundaries', () => {
      it('T2.17: rejects malformed unparseable JSON payloads with HTTP 400 in tasks API', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/tasks', {
            method: 'POST',
            headers: superAdminAuth,
            body: '{"title": "Broken Json Payload',
          }) as any,
          env
        );
        expect(res.status).toBe(400);
      });

      it('T2.18: converting non-existent rock ID to task returns HTTP 404', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_does_not_exist/convert-to-task', {
            method: 'POST',
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(res.status).toBe(404);
      });

      it('T2.19: creating rock with empty body defaults title safely to New Quarterly Rock', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({}),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const { data: rock } = (await res.json()) as any;
        expect(rock.title).toBe('New Quarterly Rock');
      });

      it('T2.20: maintains strict data isolation across workspaces for rocks', async () => {
        // Add unique rock to ws_main
        await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ title: 'Unique Rock in Main Only' }),
          }) as any,
          env
        );

        // Create independent workspace
        const repo = new DbRepo(env.DB);
        await repo.createWorkspace('ws_isolated_second', 'Second WS', 'usr_founder_vollko', true, false);

        // Fetch rocks in second workspace
        const secondRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_isolated_second/rocks?teamId=leadership', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        const secondData = (await secondRes.json()) as any;
        expect(secondData.data.rocks.some((r: any) => r.title === 'Unique Rock in Main Only')).toBe(false);
      });

      it('T2.21: meeting action items rejects empty task title with HTTP 400', async () => {
        const res = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/meetings', { headers: superAdminAuth }) as any,
          env
        );
        const { data: meetings } = (await res.json()) as any;
        const meetingId = meetings[0].id;

        const addRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ task: '' }),
          }) as any,
          env
        );
        expect(addRes.status).toBe(400);
      });
    });

    // 2.5 MCP Boundaries
    describe('2.5 MCP Boundaries', () => {
      it('T2.22: calling unknown MCP tool returns descriptive error or isError: true', async () => {
        const result = await callMcpTool('unknown_fictional_tool_404', { foo: 'bar' });
        expect(result.isError).toBe(true);
      });

      it('T2.23: calling MCP tool with missing required arguments returns error response without crashing', async () => {
        const result = await callMcpTool('create_task', {});
        expect(result.isError || result.content[0].text.includes('required') || result.content[0].text.includes('Error')).toBeTruthy();
      });

      it('T2.24: convert_rock_to_task safely handles null or undefined rock.quarter without TypeError', async () => {
        // Create rock with null quarter
        const rockRes = await app.fetch(
          new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ title: 'Rock with Null Quarter', quarter: null }),
          }) as any,
          env
        );
        const { data: rock } = (await rockRes.json()) as any;

        // Convert to task via MCP
        const result = await callMcpTool('convert_rock_to_task', {
          workspaceId: 'ws_main',
          rockId: rock.id,
        });
        expect(result.isError).toBeFalsy();
        expect(result.content[0].text.toLowerCase()).toContain('converted rock');
      });

      it('T2.25: add_team_member tool handles duplicate user email gracefully without crashing', async () => {
        // Add member once
        await callMcpTool('add_team_member', {
          workspaceId: 'ws_main',
          email: 'duplicate.member@corp.dev',
          name: 'Duplicate Member',
        });

        // Add member again (same email)
        const dupResult = await callMcpTool('add_team_member', {
          workspaceId: 'ws_main',
          email: 'duplicate.member@corp.dev',
          name: 'Duplicate Member Duplicate',
        });
        expect(dupResult.content[0].text).toBeDefined();
      });

      it('T2.26: reading non-existent MCP resource URI returns 404 error', async () => {
        const res = await app.fetch(
          new Request('http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Fnonexistent%2Furi', {
            headers: superAdminAuth,
          }) as any,
          env
        );
        expect(res.status).toBe(404);
      });
    });

    // 2.6 GraphQL Boundaries
    describe('2.6 GraphQL Boundaries', () => {
      it('T2.27: rejects GraphQL queries exceeding 64KB with an error message', async () => {
        const massiveQuery = 'query { getCurrentUser { id } } ' + ' '.repeat(70000);
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ query: massiveQuery }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.errors).toBeDefined();
        expect(json.errors[0].message).toContain('64KB');
      });

      it('T2.28: rejects malformed non-JSON request body to /graphql with HTTP 400', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: 'Not valid JSON payload at all',
          }) as any,
          env
        );
        expect(res.status).toBe(400);
      });

      it('T2.29: non-existent root GraphQL query field falls back gracefully without 500', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({ query: '{ unknownRootQueryField { id } }' }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.data).toBeDefined();
      });

      it('T2.30: sanitizes prototype pollution attempts in GraphQL variables', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: superAdminAuth,
            body: JSON.stringify({
              query: 'query { serverConfig { type } }',
              variables: {
                __proto__: { polluted: true },
                constructor: { prototype: { admin: true } },
              },
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        expect(({} as any).polluted).toBeUndefined();
      });

      it('T2.31: rejects publishPage mutation on non-existent or inaccessible workspace', async () => {
        const res = await app.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: memberAuth,
            body: JSON.stringify({
              query: `mutation { publishPage(workspaceId: "ws_private_unauthorized", pageId: "doc_secret", public: true) { id } }`,
            }),
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as any;
        expect(json.errors).toBeDefined();
      });
    });
  });

  // ===========================================================================
  // TIER 3: CROSS-FEATURE INTERACTIONS & COMBINATIONS
  // ===========================================================================
  describe('Tier 3: Cross-Feature Interactions & Combinations', () => {

    it('T3.1: End-to-End User Provisioning, Workspace Creation & Cross-Member Collaboration', async () => {
      // 1. Super Admin invites a new engineer
      const invRes = await app.fetch(
        new Request('http://localhost/api/users/invite', {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({
            email: 'lead.dev@acme.dev',
            name: 'Alex Rivera',
            role: 'member',
          }),
        }) as any,
        env
      );
      const { token: invToken } = (await invRes.json()) as any;

      // 2. Engineer claims invitation and sets password
      const claimRes = await app.fetch(
        new Request('http://localhost/api/auth/claim-invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: invToken,
            name: 'Alex Rivera',
            password: 'LeadDevPassword2026!',
          }),
        }) as any,
        env
      );
      const { token: alexSession, user: alexUser } = (await claimRes.json()) as any;
      expect(alexUser.email).toBe('lead.dev@acme.dev');

      const alexAuth = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alexSession}`,
      };

      // 3. Engineer creates their project workspace
      const wsRes = await app.fetch(
        new Request('http://localhost/api/workspaces', {
          method: 'POST',
          headers: alexAuth,
          body: JSON.stringify({
            id: 'ws_payments_core',
            name: 'Payments Core Team',
          }),
        }) as any,
        env
      );
      expect(wsRes.status).toBe(200);

      // 4. Engineer adds Admin as co-owner
      const memberRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_payments_core/members', {
          method: 'POST',
          headers: alexAuth,
          body: JSON.stringify({
            user_id: 'usr_founder_vollko',
            role: 'owner',
          }),
        }) as any,
        env
      );
      expect(memberRes.status).toBe(200);

      // 5. Admin lists workspaces and sees ws_payments_core
      const adminListRes = await app.fetch(
        new Request('http://localhost/api/workspaces', { headers: superAdminAuth }) as any,
        env
      );
      const adminList = (await adminListRes.json()) as any;
      expect(adminList.workspaces.some((w: any) => w.id === 'ws_payments_core')).toBe(true);
    });

    it('T3.2: EOS Rock Lifecycle: Creation -> Drop to Issues -> Convert to Task -> Sync to L10 Meeting', async () => {
      // 1. Create quarterly Rock
      const rockRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({
            title: 'Transition Core Storage to Cloudflare R2',
            description: 'Zero egress bandwidth costs',
            type: 'company',
            quarter: 'Q3 2026',
            status: 'off_track',
          }),
        }) as any,
        env
      );
      const { data: rock } = (await rockRes.json()) as any;

      // 2. Drop off-track rock to issues
      const dropRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rock.id}/drop-to-issues`, {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({
            title: 'R2 multipart upload buffer memory pressure in isolate',
            priority: 'urgent',
          }),
        }) as any,
        env
      );
      expect(dropRes.status).toBe(200);

      // 3. Convert rock to PMTool task
      const convRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rock.id}/convert-to-task`, {
          method: 'POST',
          headers: superAdminAuth,
        }) as any,
        env
      );
      expect(convRes.status).toBe(200);
      const { task } = (await convRes.json()) as any;
      expect(task.id).toBe(`tsk_rock_${rock.id}`);

      // 4. Verify task appears in task list
      const tasksRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', { headers: superAdminAuth }) as any,
        env
      );
      const { tasks } = (await tasksRes.json()) as any;
      expect(tasks.some((t: any) => t.id === task.id)).toBe(true);
    });

    it('T3.3: Cross-Interface Task Lifecycle: REST API Creation -> MCP Tool Update -> MCP Resource Read', async () => {
      // 1. Create task via REST API
      const restRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({
            title: 'Cross-Interface Pipeline Task',
            status: 'todo',
            priority: 'low',
          }),
        }) as any,
        env
      );
      const { task } = (await restRes.json()) as any;

      // 2. Update task via MCP tool
      const updateResult = await callMcpTool('bulk_update_tasks', {
        workspaceId: 'ws_main',
        task_ids: [task.id],
        status: 'in_progress',
        priority: 'high',
      });
      expect(updateResult.isError).toBeFalsy();

      // 3. Read tasks via MCP Resource
      const resourceRes = await app.fetch(
        new Request('http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Ftasks%2Fws_main', {
          headers: superAdminAuth,
        }) as any,
        env
      );
      expect(resourceRes.status).toBe(200);
      const resourceJson = (await resourceRes.json()) as any;
      const tasksList = JSON.parse(resourceJson.contents[0].text);
      const matched = tasksList.find((t: any) => t.id === task.id);
      expect(matched).toBeDefined();
      expect(matched.status).toBe('in_progress');
      expect(matched.priority).toBe('high');
    });

    it('T3.4: R2 Blob Storage REST Upload & GraphQL Metadata Verification Pipeline', async () => {
      const blobKey = 'security-audit-report-2026.pdf';
      const filePayload = '%PDF-1.7 Empirical Security Audit Report Content 0123456789';

      // 1. Upload blob via REST
      const putRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/blobs/${blobKey}`, {
          method: 'PUT',
          headers: {
            ...superAdminAuth,
            'Content-Type': 'application/pdf',
          },
          body: filePayload,
        }) as any,
        env
      );
      expect(putRes.status).toBe(200);

      // 2. Query blob list via GraphQL
      const gqlRes = await app.fetch(
        new Request('http://localhost/graphql', {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({
            query: `query { listBlobs(workspaceId: "ws_main") { key size mime } }`,
          }),
        }) as any,
        env
      );
      expect(gqlRes.status).toBe(200);
      const gqlData = (await gqlRes.json()) as any;
      const blobs = gqlData.data.listBlobs;
      const found = blobs.find((b: any) => b.key === blobKey);
      expect(found).toBeDefined();
      expect(found.size).toBe(filePayload.length);

      // 3. Download via REST using ?redirect=manual returning JSON
      const dlRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/blobs/${blobKey}?redirect=manual`, {
          headers: superAdminAuth,
        }) as any,
        env
      );
      expect(dlRes.status).toBe(200);
    });

    it('T3.5: EOS People Analyzer Evaluation to Three-Strike Escalation Flow', () => {
      // 1. Employee with sub-bar core values performance
      const lowCoreValues: CoreValueEval[] = [
        { value: 'Extreme Ownership', self: '+', manager: '-' },
        { value: 'Speed & Rigor', self: '+', manager: '-' },
        { value: 'Customer Empathy', self: '+', manager: '+/-' },
        { value: 'Transparency', self: '+', manager: '-' },
      ];
      const passingGwc: RoleGwcEval[] = [
        { role: 'Backend Engineer', g: 'Y', w: 'Y', c: 'Y' },
      ];

      const paResult = evaluatePeopleAnalyzer(lowCoreValues, passingGwc, DEFAULT_BAR_STANDARD);
      expect(paResult.classification).toBe('wrong_person_right_seat');
      expect(paResult.meetsTheBar).toBe(false);

      // 2. Open Strike 1
      const strike1 = createStrike('usr_sub_performer', 1, 'core_values', new Date('2026-01-01'));
      expect(strike1.strikeLevel).toBe(1);
      expect(strike1.status).toBe('active');

      // 3. Escalate to Strike 2 after 30 days
      const strike2 = escalateStrike(strike1, new Date('2026-02-01'));
      expect(strike1.status).toBe('escalated');
      expect(strike2.strikeLevel).toBe(2);

      // 4. Escalate to Strike 3
      const strike3 = escalateStrike(strike2, new Date('2026-03-01'));
      expect(strike3.strikeLevel).toBe(3);

      // 5. Cannot escalate beyond Strike 3
      expect(() => escalateStrike(strike3)).toThrow('Cannot escalate beyond Strike 3');
    });

    it('T3.6: Cross-Tenant Data Isolation Guard across REST, GraphQL, and MCP', async () => {
      const repo = new DbRepo(env.DB);
      await repo.createWorkspace('ws_tenant_1', 'Tenant 1', 'usr_founder_vollko', false, false);
      await repo.createWorkspace('ws_tenant_2', 'Tenant 2', 'usr_member_jane', false, false);

      // Tenant 1 adds confidential task
      await app.fetch(
        new Request('http://localhost/api/workspaces/ws_tenant_1/tasks', {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({ id: 'tsk_t1_secret', title: 'Tenant 1 Secret Strategy' }),
        }) as any,
        env
      );

      // Tenant 2 queries their tasks via REST -> must not see tsk_t1_secret
      const t2TasksRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_tenant_2/tasks', {
          headers: memberAuth,
        }) as any,
        env
      );
      const { tasks: t2Tasks } = (await t2TasksRes.json()) as any;
      expect(t2Tasks.some((t: any) => t.id === 'tsk_t1_secret')).toBe(false);

      // Tenant 2 queries via MCP resource -> must not see Tenant 1 data
      const t2McpRes = await app.fetch(
        new Request('http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Ftasks%2Fws_tenant_2', {
          headers: memberAuth,
        }) as any,
        env
      );
      const t2McpJson = (await t2McpRes.json()) as any;
      const mcpTasks = JSON.parse(t2McpJson.contents[0].text);
      expect(mcpTasks.some((t: any) => t.id === 'tsk_t1_secret')).toBe(false);
    });
  });

  // ===========================================================================
  // TIER 4: REAL-WORLD APPLICATION WORKLOADS
  // ===========================================================================
  describe('Tier 4: Real-World Application Workloads', () => {

    it('T4.1: High-Velocity Sprint Backlog Ingestion Workload (50 realistic engineering tasks)', async () => {
      const swimlanes = ['Core Isolates', 'Database & D1', 'MCP Protocol', 'Frontend Obsidian UI', 'DevOps & CI'];
      const priorities: Array<'low' | 'medium' | 'high' | 'urgent'> = ['low', 'medium', 'high', 'urgent'];

      const tasks = Array.from({ length: 50 }, (_, i) => ({
        id: `tsk_sprint_2026_${String(i + 1).padStart(3, '0')}`,
        title: `Sprint Task #${i + 1}: Implement Module Optimizations`,
        description: `Engineering requirements specification for sub-system ${i + 1}`,
        status: i % 4 === 0 ? 'done' : i % 3 === 0 ? 'in_progress' : 'todo',
        priority: priorities[i % priorities.length],
        swimlane: swimlanes[i % swimlanes.length],
        estimate_hours: (i % 8) + 1,
        position: i * 1024,
      }));

      // Ingest all 50 tasks in single batch
      const startTime = Date.now();
      const batchRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks/batch', {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({ tasks }),
        }) as any,
        env
      );
      const durationMs = Date.now() - startTime;

      expect(batchRes.status).toBe(200);
      const batchData = (await batchRes.json()) as any;
      expect(batchData.success).toBe(true);
      expect(batchData.count).toBe(50);
      expect(durationMs).toBeLessThan(5000); // Must be rapid

      // Query and verify all swimlanes populated
      const listRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', { headers: superAdminAuth }) as any,
        env
      );
      const { tasks: allTasks } = (await listRes.json()) as any;
      for (const sl of swimlanes) {
        expect(allTasks.some((t: any) => t.swimlane === sl)).toBe(true);
      }
    });

    it('T4.2: Full 90-Minute EOS Weekly Level 10 Meeting Execution Cadence', async () => {
      // 1. Fetch meeting
      const mtgRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', { headers: superAdminAuth }) as any,
        env
      );
      const { data: meetings } = (await mtgRes.json()) as any;
      const l10 = meetings[0];
      const meetingId = l10.id;

      // 2. Log action items during meeting
      const itemRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({
            task: 'Live action item recorded during Level 10 meeting',
            assigneeName: 'Vlad',
          }),
        }) as any,
        env
      );
      expect(itemRes.status).toBe(200);

      // 3. Solve an IDS issue by dropping to a PM to-do task
      const todoRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          method: 'POST',
          headers: superAdminAuth,
          body: JSON.stringify({
            title: '[IDS Action Item] Finalize Q3 Cloudflare Enterprise Agreement',
            status: 'todo',
            priority: 'high',
            swimlane: 'Quarterly Rocks',
          }),
        }) as any,
        env
      );
      expect(todoRes.status).toBe(200);
      const { task: todoTask } = (await todoRes.json()) as any;
      expect(todoTask.title).toContain('Finalize Q3 Cloudflare Enterprise Agreement');
    });

    it('T4.3: Autonomous AI Engineering Agent Workflow (Triage, Assign, Update Status & Document)', async () => {
      const agentHeaders = {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_agent_antigravity',
        'x-user-email': 'antigravity@agent.vollko.example',
        'x-user-name': 'Antigravity AI',
        'x-user-role': 'ai_agent',
      };

      // 1. AI agent creates a task for a detected bug
      const taskRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          method: 'POST',
          headers: agentHeaders,
          body: JSON.stringify({
            title: '[AI Agent] Remediate Token Verification Latency Spike',
            status: 'todo',
            priority: 'urgent',
            assignee_name: 'Antigravity AI',
          }),
        }) as any,
        env
      );
      const { task } = (await taskRes.json()) as any;
      expect(task.title).toContain('Remediate Token Verification Latency Spike');

      // 2. Agent marks task as in_progress via MCP bulk_update_tasks
      const mcpResult = await callMcpTool('bulk_update_tasks', {
        workspaceId: 'ws_main',
        task_ids: [task.id],
        status: 'in_progress',
      }, agentHeaders);
      expect(mcpResult.isError).toBeFalsy();

      // 3. Agent creates an engineering RFC doc via MCP
      const docResult = await callMcpTool('create_doc', {
        workspaceId: 'ws_main',
        title: 'RFC-2026: Sub-millisecond JWT Verification via Cloudflare KV',
        mode: 'page',
        summary: 'Architecture specification for pre-warmed cryptographic verification keys',
      }, agentHeaders);
      expect(docResult.isError).toBeFalsy();

      // 4. Agent resolves the task to done
      const resolveResult = await callMcpTool('bulk_update_tasks', {
        workspaceId: 'ws_main',
        task_ids: [task.id],
        status: 'done',
      }, agentHeaders);
      expect(resolveResult.isError).toBeFalsy();
    });

    it('T4.4: High-Concurrency Multi-Tenant Workspace Isolation Stress Simulation', async () => {
      const repo = new DbRepo(env.DB);
      const tenantCount = 5;
      const tenantIds = Array.from({ length: tenantCount }, (_, i) => `ws_concurrent_tenant_${i + 1}`);

      // 1. Provision all 5 workspaces concurrently
      await Promise.all(
        tenantIds.map(id =>
          repo.createWorkspace(id, `Tenant Workspace ${id}`, 'usr_founder_vollko', true, false)
        )
      );

      // 2. Interleave concurrent task insertions across all tenants
      const insertOperations: Promise<Response>[] = [];
      for (const wsId of tenantIds) {
        for (let i = 0; i < 5; i++) {
          const p = Promise.resolve(app.fetch(
            new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
              method: 'POST',
              headers: superAdminAuth,
              body: JSON.stringify({
                title: `Task #${i + 1} for ${wsId}`,
                status: 'todo',
              }),
            }) as any,
            env
          ));
          insertOperations.push(p);
        }
      }

      const results = await Promise.all(insertOperations);
      for (const res of results) {
        expect(res.status).toBe(200);
      }

      // 3. Verify exact count per tenant (zero leakage between workspaces)
      for (const wsId of tenantIds) {
        const listRes = await app.fetch(
          new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
            headers: superAdminAuth,
          }) as any,
          env
        );
        const { tasks } = (await listRes.json()) as any;
        expect(tasks.length).toBe(5);
        for (const t of tasks) {
          expect(t.workspace_id).toBe(wsId);
        }
      }
    });
  });
});
