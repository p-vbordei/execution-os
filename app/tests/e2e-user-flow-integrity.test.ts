import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('PMTool User-Flow Integrity (drag, reorder, workspace & task lifecycle)', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-user-email': 'vlad@personal.pmtool',
    'x-user-name': 'Vlad Architect',
  };

  beforeEach(() => {
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-E2E-Integrity',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  async function createWorkspaceViaRest(name: string): Promise<string> {
    const res = await app.fetch(
      new Request('http://localhost/api/workspaces', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name }),
      }) as any,
      env
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    return data.workspace.id;
  }

  async function createTask(wsId: string, body: any): Promise<any> {
    const res = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(body),
      }) as any,
      env
    );
    return { status: res.status, body: (await res.json()) as any };
  }

  it('rejects silent overwrite: POST with an existing task id returns 409', async () => {
    const wsId = await createWorkspaceViaRest('Conflict WS');
    const first = await createTask(wsId, { id: 'tsk_unique_1', title: 'First' });
    expect(first.status).toBe(200);

    const second = await createTask(wsId, { id: 'tsk_unique_1', title: 'Overwrite attempt' });
    expect(second.status).toBe(409);
    expect(second.body.error).toMatch(/already exists/);

    // Original task untouched
    const getRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any,
      env
    );
    const list = (await getRes.json()) as any;
    const kept = list.tasks.find((t: any) => t.id === 'tsk_unique_1');
    expect(kept.title).toBe('First');
  });

  it('returns 404 when deleting a task that does not exist', async () => {
    const wsId = await createWorkspaceViaRest('Delete WS');
    const res = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks/tsk_ghost`, {
        method: 'DELETE',
        headers: authHeaders,
      }) as any,
      env
    );
    expect(res.status).toBe(404);
  });

  it('renormalizes positions transactionally via the reorder endpoint', async () => {
    const wsId = await createWorkspaceViaRest('Reorder WS');
    const ids: string[] = [];
    for (const title of ['Alpha', 'Beta', 'Gamma']) {
      const created = await createTask(wsId, { title, status: 'todo', position: 5 });
      expect(created.status).toBe(200);
      ids.push(created.body.task.id);
    }

    const reorderRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ orderedIds: [ids[2], ids[0], ids[1]], status: 'in_progress' }),
      }) as any,
      env
    );
    expect(reorderRes.status).toBe(200);
    const reorderBody = (await reorderRes.json()) as any;
    expect(reorderBody.count).toBe(3);

    const getRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any,
      env
    );
    const list = (await getRes.json()) as any;
    const byId: Record<string, any> = Object.fromEntries(list.tasks.map((t: any) => [t.id, t]));
    expect(byId[ids[2]].position).toBe(0);
    expect(byId[ids[0]].position).toBe(1024);
    expect(byId[ids[1]].position).toBe(2048);
    expect(byId[ids[2]].status).toBe('in_progress');
  });

  it('rejects reorder with invalid status and empty orderedIds', async () => {
    const wsId = await createWorkspaceViaRest('Reorder Guard WS');
    const badStatus = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ orderedIds: ['tsk_x'], status: 'flying' }),
      }) as any,
      env
    );
    expect(badStatus.status).toBe(400);

    const empty = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ orderedIds: [] }),
      }) as any,
      env
    );
    expect(empty.status).toBe(400);
  });

  it('reports per-item batch errors without silently dropping them', async () => {
    const wsId = await createWorkspaceViaRest('Batch WS');
    const existing = await createTask(wsId, { id: 'tsk_batch_kept', title: 'Kept' });
    expect(existing.status).toBe(200);

    const res = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks/batch`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          tasks: [
            { title: 'Batch One' },
            { id: 'tsk_batch_kept', title: 'Overwrite attempt' },
            'not-an-object',
            { title: 'Batch Two' },
          ],
        }),
      }) as any,
      env
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.count).toBe(2);
    expect(body.success).toBe(false);
    expect(body.errors.length).toBe(2);
    expect(body.errors[0].id).toBe('tsk_batch_kept');
  });

  it('deletes a workspace for real, owner-only, and protects the main workspace', async () => {
    const wsId = await createWorkspaceViaRest('Disposable WS');

    // Owner deletes: gone for real
    const delRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}`, {
        method: 'DELETE',
        headers: authHeaders,
      }) as any,
      env
    );
    expect(delRes.status).toBe(200);

    const tasksRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any,
      env
    );
    expect(tasksRes.status).toBe(404);

    // Second delete reports not found
    const delAgain = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}`, {
        method: 'DELETE',
        headers: authHeaders,
      }) as any,
      env
    );
    expect(delAgain.status).toBe(404);

    // Main workspace is protected
    const delMain = await app.fetch(
      new Request('http://localhost/api/workspaces/ws_main', {
        method: 'DELETE',
        headers: authHeaders,
      }) as any,
      env
    );
    expect(delMain.status).toBe(400);
  });

  it('denies workspace deletion to anonymous visitors', async () => {
    const wsId = await createWorkspaceViaRest('Guarded WS');
    const res = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}`, { method: 'DELETE' }) as any,
      env
    );
    expect(res.status).toBe(401);
  });

  it('resolves task assignees against the user directory instead of inventing ids', async () => {
    const wsId = await createWorkspaceViaRest('Assignee WS');
    const created = await createTask(wsId, { title: 'Assigned work', assignee_name: 'Vlad Architect' });
    expect(created.status).toBe(200);
    // Name kept, id resolved to a real directory user (or left to current user), never usr_vlad-style fiction
    expect(created.body.task.assignee_name).toBe('Vlad Architect');
    expect(created.body.task.assignee_id).not.toMatch(/^usr_vlad$/);
  });

  it('autosaves doc content end-to-end (PUT content -> GET doc)', async () => {
    const wsId = await createWorkspaceViaRest('Docs WS');
    const createRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Living spec', mode: 'page' }),
      }) as any,
      env
    );
    expect(createRes.status).toBe(200);
    const docId = ((await createRes.json()) as any).doc.id;

    const putRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs/${docId}/content`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ text: '# Living spec\nEdited on mobile.' }),
      }) as any,
      env
    );
    expect(putRes.status).toBe(200);

    const getRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs/${docId}`, { headers: authHeaders }) as any,
      env
    );
    const getBody = (await getRes.json()) as any;
    expect(getBody.doc.content).toContain('Edited on mobile.');

    // Second save replaces, not appends
    await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs/${docId}/content`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ text: 'Replaced.' }),
      }) as any,
      env
    );
    const getRes2 = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs/${docId}`, { headers: authHeaders }) as any,
      env
    );
    expect(((await getRes2.json()) as any).doc.content).toBe('Replaced.');
  });

  it('rejects doc content writes without auth or for unknown docs', async () => {
    const wsId = await createWorkspaceViaRest('Docs Guard WS');

    const anon = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs/doc_x/content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'hi' }),
      }) as any,
      env
    );
    expect(anon.status).toBe(401);

    const missing = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs/doc_nope/content`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ text: 'hi' }),
      }) as any,
      env
    );
    expect(missing.status).toBe(404);
  });

  it('hides private docs from outsiders via GraphQL page lookup', async () => {
    const wsId = await createWorkspaceViaRest('Private Docs WS');
    const docRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/docs`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Secret plan', mode: 'page' }),
      }) as any,
      env
    );
    expect(docRes.status).toBe(200);
    const docId = ((await docRes.json()) as any).doc.id;

    const outsiderHeaders = {
      'Content-Type': 'application/json',
      'x-user-email': 'stranger@outside.io',
    };
    const gqlRes = await app.fetch(
      new Request('http://localhost/graphql', {
        method: 'POST',
        headers: outsiderHeaders,
        body: JSON.stringify({
          query: `query { getWorkspacePageById(workspaceId: "${wsId}", pageId: "${docId}") { id } }`,
        }),
      }) as any,
      env
    );
    const gqlBody = (await gqlRes.json()) as any;
    expect(gqlBody.data.getWorkspacePageById).toBeNull();
  });
});
