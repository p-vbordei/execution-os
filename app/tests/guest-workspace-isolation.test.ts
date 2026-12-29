import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';
import { DbRepo } from '../src/db/repo';

/**
 * Regression: unauthenticated guests (usr_anonymous) used to be able to read and
 * write the shared team workspace, because `is_team = 1` workspaces were visible
 * to ANY userId, including the anonymous guest id.
 */
describe('Guest (anonymous) workspace isolation', () => {
  let env: Env;
  let repo: DbRepo;

  beforeEach(async () => {
    const fakeDb = new FakeD1Database();
    env = {
      DB: fakeDb as any,
      BLOBS: new FakeR2Bucket() as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-Guest-Isolation',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
    repo = new DbRepo(env.DB);
    await repo.ensureSchema();
  });

  const guest = (path: string, init: RequestInit = {}) =>
    app.fetch(new Request(`http://localhost${path}`, init) as any, env);

  it('repo.getWorkspaceById hides team workspaces from guest ids', async () => {
    expect(await repo.getWorkspaceById('ws_main', 'usr_anonymous')).toBeNull();
    expect(await repo.getWorkspaceById('ws_main', 'usr_anon')).toBeNull();
    // Authenticated users and internal (no user) lookups are unaffected.
    expect(await repo.getWorkspaceById('ws_main', 'usr_founder_vollko')).not.toBeNull();
    expect(await repo.getWorkspaceById('ws_main')).not.toBeNull();
  });

  it('guests can still see explicitly public workspaces', async () => {
    await repo.createWorkspace('ws_public_guest', 'Public', 'usr_founder_vollko', false, true);
    const ws = await repo.getWorkspaceById('ws_public_guest', 'usr_anonymous');
    expect(ws?.id).toBe('ws_public_guest');
  });

  it('guest cannot list, create or export tasks in the team workspace', async () => {
    const list = await guest('/api/workspaces/ws_main/tasks');
    expect([401, 403, 404]).toContain(list.status);

    const create = await guest('/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'guest write probe' }),
    });
    expect([401, 403, 404]).toContain(create.status);

    const exp = await guest('/api/workspaces/ws_main/export');
    expect([401, 403, 404]).toContain(exp.status);
  });

  it('guest MCP tool calls are rejected for the team workspace', async () => {
    const res = await guest('/mcp/tools/call', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'list_tasks', arguments: {} }),
    });
    const body = (await res.json()) as any;
    expect(res.status >= 400 || body.isError === true).toBe(true);
  });

  it('authenticated member still has access to the team workspace', async () => {
    const res = await guest('/api/workspaces/ws_main/tasks', {
      headers: { 'x-user-email': 'founder@vollko.example' },
    });
    expect(res.status).toBe(200);
  });
});
