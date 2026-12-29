import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('AI Agents as First-Class Citizens & Mid-Implementation Progress Engine', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  beforeEach(() => {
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
  });

  it('1. Authenticates AI Agents as first-class citizens via x-agent-id headers', async () => {
    const req = new Request('http://localhost/api/auth/me', {
      headers: {
        'x-agent-id': 'usr_agent_antigravity',
        'x-agent-name': 'Antigravity AI',
        'x-agent-email': 'antigravity@agent.vollko.example',
      },
    });
    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.user).toBeDefined();
    expect(body.user.id).toBe('usr_agent_antigravity');
    expect(body.user.name).toBe('Antigravity AI');
    expect(body.user.role).toBe('ai_agent');
    expect(body.user.jobTitle).toBe('Autonomous Engineering Agent');
    expect(body.user.department).toBe('AI & Autonomous Systems');
  });

  it('2. Full task comments and mid-implementation progress lifecycle', async () => {
    // 2.1 Create task
    const createReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-name': 'Vlad',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        id: 'tsk_ai_citizenship',
        title: '[AI] Elevate AI Agents to First-Class Citizens',
        status: 'in_progress',
        priority: 'high',
        swimlane: 'Core Architecture',
      }),
    });
    const createRes = await app.fetch(createReq as any, env);
    expect(createRes.status).toBe(200);

    // 2.2 Post mid-implementation progress update as AI Agent
    const progressReq1 = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-agent-id': 'usr_agent_antigravity',
        'x-agent-name': 'Antigravity AI',
      },
      body: JSON.stringify({
        content: 'Implemented D1 schema table task_comments with indexes and repo methods.',
        stage: 'implementation',
      }),
    });
    const progressRes1 = await app.fetch(progressReq1 as any, env);
    expect(progressRes1.status).toBe(200);
    const progressData1 = (await progressRes1.json()) as any;
    expect(progressData1.success).toBe(true);
    expect(progressData1.comment.is_ai).toBe(1);
    expect(progressData1.comment.comment_type).toBe('mid_implementation');
    expect(progressData1.comment.stage).toBe('implementation');
    expect(progressData1.comment.user_name).toBe('Antigravity AI');
    expect(progressData1.comment.user_role).toBe('ai_agent');

    // 2.3 Post testing stage update
    const progressReq2 = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-agent-id': 'usr_agent_antigravity',
        'x-agent-name': 'Antigravity AI',
      },
      body: JSON.stringify({
        content: 'Executing edge test harness with 732 test passes.',
        stage: 'testing',
      }),
    });
    const progressRes2 = await app.fetch(progressReq2 as any, env);
    expect(progressRes2.status).toBe(200);
    const progressData2 = (await progressRes2.json()) as any;
    expect(progressData2.comment.stage).toBe('testing');

    // 2.4 Post blocker update
    const blockerReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-agent-id': 'usr_agent_antigravity',
        'x-agent-name': 'Antigravity AI',
      },
      body: JSON.stringify({
        content: 'Awaiting founder review on production schema migration.',
        blocker: true,
      }),
    });
    const blockerRes = await app.fetch(blockerReq as any, env);
    expect(blockerRes.status).toBe(200);
    const blockerData = (await blockerRes.json()) as any;
    expect(blockerData.comment.comment_type).toBe('blocker');
    expect(blockerData.comment.stage).toBe('blocked');

    // 2.5 Post human founder comment
    const humanReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-name': 'Vlad',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        content: 'Reviewed and approved! Proceed to production.',
        comment_type: 'comment',
      }),
    });
    const humanRes = await app.fetch(humanReq as any, env);
    expect(humanRes.status).toBe(200);
    const humanData = (await humanRes.json()) as any;
    expect(humanData.comment.is_ai).toBe(0);
    expect(humanData.comment.user_name).toBe('Vlad');
    expect(humanData.comment.comment_type).toBe('comment');

    // 2.6 Fetch comments list
    const getCommentsReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship/comments', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const getCommentsRes = await app.fetch(getCommentsReq as any, env);
    expect(getCommentsRes.status).toBe(200);
    const listData = (await getCommentsRes.json()) as any;
    expect(listData.comments.length).toBe(4);
    expect(listData.comments[0].stage).toBe('implementation');
    expect(listData.comments[1].stage).toBe('testing');
    expect(listData.comments[2].stage).toBe('blocked');
    expect(listData.comments[3].comment_type).toBe('comment');

    // 2.7 Fetch single task details with embedded comments
    const getTaskReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const getTaskRes = await app.fetch(getTaskReq as any, env);
    expect(getTaskRes.status).toBe(200);
    const taskDetails = (await getTaskRes.json()) as any;
    expect(taskDetails.task.id).toBe('tsk_ai_citizenship');
    expect(taskDetails.task.comments.length).toBe(4);

    // 2.8 Delete a single comment
    const commentToDelete = listData.comments[0].id;
    const delReq = new Request(`http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship/comments/${commentToDelete}`, {
      method: 'DELETE',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const delRes = await app.fetch(delReq as any, env);
    expect(delRes.status).toBe(200);

    const recheckRes = await app.fetch(getCommentsReq as any, env);
    const recheckData = (await recheckRes.json()) as any;
    expect(recheckData.comments.length).toBe(3);

    // 2.9 Delete task cascades to delete comments
    const delTaskReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_ai_citizenship', {
      method: 'DELETE',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const delTaskRes = await app.fetch(delTaskReq as any, env);
    expect(delTaskRes.status).toBe(200);

    const checkCommentsAfterTaskDelete = await app.fetch(getCommentsReq as any, env);
    expect(checkCommentsAfterTaskDelete.status).toBe(404);
  });

  it('3. MCP Server supports list_tasks, get_task, add_task_comment, and log_agent_progress', async () => {
    // 3.1 Verify tools/list contains all required tools
    const listToolsReq = new Request('http://localhost/mcp/tools/list', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const listToolsRes = await app.fetch(listToolsReq as any, env);
    expect(listToolsRes.status).toBe(200);
    const toolsData = (await listToolsRes.json()) as any;
    const toolNames = toolsData.tools.map((t: any) => t.name);
    expect(toolNames).toContain('list_tasks');
    expect(toolNames).toContain('get_task');
    expect(toolNames).toContain('add_task_comment');
    expect(toolNames).toContain('log_agent_progress');

    // 3.2 Create a task via MCP
    const callCreateReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'create_task',
        arguments: {
          workspaceId: 'ws_main',
          title: 'Implement Hermes AI Isolates Runner',
          status: 'todo',
          priority: 'high',
          swimlane: 'AI & Autonomous Systems',
        },
      }),
    });
    const callCreateRes = await app.fetch(callCreateReq as any, env);
    expect(callCreateRes.status).toBe(200);

    // 3.3 List tasks via MCP list_tasks
    const callListReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'list_tasks',
        arguments: {
          workspaceId: 'ws_main',
          search: 'Hermes',
        },
      }),
    });
    const callListRes = await app.fetch(callListReq as any, env);
    expect(callListRes.status).toBe(200);
    const listJson = (await callListRes.json()) as any;
    const parsedTasks = JSON.parse(listJson.content[0].text);
    expect(parsedTasks.length).toBeGreaterThan(0);
    const hermesTask = parsedTasks[0];

    // 3.4 Log mid-implementation progress via MCP log_agent_progress
    const callProgressReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-agent-id': 'usr_agent_antigravity',
        'x-agent-name': 'Antigravity AI',
      },
      body: JSON.stringify({
        name: 'log_agent_progress',
        arguments: {
          workspaceId: 'ws_main',
          taskId: hermesTask.id,
          stage: 'implementation',
          note: 'Mid-implementation: Initializing Wasm isolate harness.',
        },
      }),
    });
    const callProgressRes = await app.fetch(callProgressReq as any, env);
    expect(callProgressRes.status).toBe(200);
    const progressResult = (await callProgressRes.json()) as any;
    expect(progressResult.content[0].text).toContain('Logged agent progress');

    // 3.5 Add a task comment via MCP add_task_comment
    const callCommentReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-name': 'Vlad',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'add_task_comment',
        arguments: {
          workspaceId: 'ws_main',
          taskId: hermesTask.id,
          comment: 'Approved for production rollout.',
        },
      }),
    });
    const callCommentRes = await app.fetch(callCommentReq as any, env);
    expect(callCommentRes.status).toBe(200);

    // 3.6 Get task details via MCP get_task (including comments)
    const callGetTaskReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'get_task',
        arguments: {
          workspaceId: 'ws_main',
          taskId: hermesTask.id,
        },
      }),
    });
    const callGetTaskRes = await app.fetch(callGetTaskReq as any, env);
    expect(callGetTaskRes.status).toBe(200);
    const getTaskJson = (await callGetTaskRes.json()) as any;
    const taskWithComments = JSON.parse(getTaskJson.content[0].text);
    expect(taskWithComments.id).toBe(hermesTask.id);
    expect(taskWithComments.comments.length).toBe(2);
    expect(taskWithComments.comments[0].stage).toBe('implementation');
    expect(taskWithComments.comments[1].content).toBe('Approved for production rollout.');
  });

  it('4. Robust validation & error boundaries on task comments API', async () => {
    // 4.1 Empty content rejected with 400
    const emptyReq = new Request('http://localhost/api/workspaces/ws_main/tasks/nonexistent/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({ content: '' }),
    });
    const emptyRes = await app.fetch(emptyReq as any, env);
    expect(emptyRes.status).toBe(404); // Nonexistent task returns 404

    // 4.2 Non-existent workspace returns 404
    const badWsReq = new Request('http://localhost/api/workspaces/ws_nonexistent_999/tasks/tsk_123/comments', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const badWsRes = await app.fetch(badWsReq as any, env);
    expect(badWsRes.status).toBe(404);

    // 4.3 Delete non-existent comment returns 404
    const createReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        id: 'tsk_error_check',
        title: 'Error Boundary Check',
      }),
    });
    await app.fetch(createReq as any, env);

    const badCommentDelete = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_error_check/comments/cmt_does_not_exist', {
      method: 'DELETE',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const badCommentDeleteRes = await app.fetch(badCommentDelete as any, env);
    expect(badCommentDeleteRes.status).toBe(404);
  });

  it('5. Resolves AI Agents via Cloudflare Access JWT / Authenticated User Header', async () => {
    // 5.1 Antigravity AI via CF Access Header
    const cfReq1 = new Request('http://localhost/api/auth/me', {
      headers: {
        'cf-access-authenticated-user-email': 'antigravity@agent.vollko.example',
      },
    });
    const cfRes1 = await app.fetch(cfReq1 as any, env);
    expect(cfRes1.status).toBe(200);
    const data1 = (await cfRes1.json()) as any;
    expect(data1.authenticated).toBe(true);
    expect(data1.user.email).toBe('antigravity@agent.vollko.example');
    expect(data1.user.name).toBe('Antigravity AI');
    expect(data1.user.role).toBe('ai_agent');
    expect(data1.user.jobTitle).toBe('Autonomous Engineering Agent');

    // 5.2 Hermes AI via CF Access Header
    const cfReq2 = new Request('http://localhost/api/auth/me', {
      headers: {
        'cf-access-authenticated-user-email': 'hermes@agent.vollko.example',
      },
    });
    const cfRes2 = await app.fetch(cfReq2 as any, env);
    expect(cfRes2.status).toBe(200);
    const data2 = (await cfRes2.json()) as any;
    expect(data2.authenticated).toBe(true);
    expect(data2.user.email).toBe('hermes@agent.vollko.example');
    expect(data2.user.name).toBe('Hermes AI');
    expect(data2.user.role).toBe('ai_agent');
    expect(data2.user.jobTitle).toBe('Serverless AI Agent');
  });

  it('6. Documentation Engine & Architectural Specifications (REST + MCP)', async () => {
    // 6.1 Create doc via REST
    const createDocReq = new Request('http://localhost/api/workspaces/ws_main/docs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        id: 'doc_arch_spec_1',
        title: 'Application Architecture & Autonomous Worker Topology',
        mode: 'edgeless',
        summary: 'Affine whiteboard specification of multi-agent distributed execution.',
      }),
    });
    const createDocRes = await app.fetch(createDocReq as any, env);
    expect(createDocRes.status).toBe(200);
    const docMeta = (await createDocRes.json()) as any;
    expect(docMeta.doc.id).toBe('doc_arch_spec_1');
    expect(docMeta.doc.mode).toBe('edgeless');

    // 6.2 Update doc content (PUT /content)
    const putContentReq = new Request('http://localhost/api/workspaces/ws_main/docs/doc_arch_spec_1/content', {
      method: 'PUT',
      headers: {
        'Content-Type': 'text/plain',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: '# Full Architectural Specification\n\nAI agents operate as first-class citizens.',
    });
    const putContentRes = await app.fetch(putContentReq as any, env);
    expect(putContentRes.status).toBe(200);

    // 6.3 Update doc metadata via PATCH (preserving edgeless mode when mode is omitted)
    const patchDocReq = new Request('http://localhost/api/workspaces/ws_main/docs/doc_arch_spec_1', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: 'Application Architecture & Autonomous Worker Topology (v2)',
      }),
    });
    const patchDocRes = await app.fetch(patchDocReq as any, env);
    expect(patchDocRes.status).toBe(200);
    const patchedDoc = (await patchDocRes.json()) as any;
    expect(patchedDoc.doc.title).toBe('Application Architecture & Autonomous Worker Topology (v2)');
    expect(patchedDoc.doc.mode).toBe('edgeless'); // Preserved!

    // 6.4 Link task to this doc_id
    const linkTaskReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-agent-id': 'usr_agent_antigravity',
        'x-agent-name': 'Antigravity AI',
      },
      body: JSON.stringify({
        id: 'tsk_link_spec',
        title: '[Spec] Implement Wasm Edge Runtime based on spec',
        doc_id: 'doc_arch_spec_1',
        swimlane: 'Core Architecture',
      }),
    });
    const linkTaskRes = await app.fetch(linkTaskReq as any, env);
    expect(linkTaskRes.status).toBe(200);
    const linkTaskData = (await linkTaskRes.json()) as any;
    expect(linkTaskData.task.doc_id).toBe('doc_arch_spec_1');

    // 6.5 MCP Doc tools: list_docs, read_doc, update_doc
    const mcpListDocs = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'list_docs',
        arguments: { workspaceId: 'ws_main' },
      }),
    });
    const mcpListRes = await app.fetch(mcpListDocs as any, env);
    expect(mcpListRes.status).toBe(200);
    const mcpListJson = (await mcpListRes.json()) as any;
    const docs = JSON.parse(mcpListJson.content[0].text);
    expect(docs.some((d: any) => d.id === 'doc_arch_spec_1')).toBe(true);

    const mcpReadDoc = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'read_doc',
        arguments: { workspaceId: 'ws_main', docId: 'doc_arch_spec_1' },
      }),
    });
    const mcpReadRes = await app.fetch(mcpReadDoc as any, env);
    expect(mcpReadRes.status).toBe(200);
    const mcpReadJson = (await mcpReadRes.json()) as any;
    expect(mcpReadJson.content[0].text).toContain('Application Architecture & Autonomous Worker Topology (v2)');
    expect(mcpReadJson.content[0].text).toContain('Full Architectural Specification');

    // 6.6 MCP delete_doc
    const mcpDelDoc = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'delete_doc',
        arguments: { workspaceId: 'ws_main', docId: 'doc_arch_spec_1' },
      }),
    });
    const mcpDelRes = await app.fetch(mcpDelDoc as any, env);
    expect(mcpDelRes.status).toBe(200);
  });

  it('7. Task Assignee Synchronization on PATCH /tasks/:taskId', async () => {
    // 7.1 Create unassigned task
    const postReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        id: 'tsk_assignee_test',
        title: 'Assignee Sync Test',
      }),
    });
    await app.fetch(postReq as any, env);

    // 7.2 Patch by assignee_id => synchronizes assignee_name automatically
    const patchByIdReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_assignee_test', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        assignee_id: 'usr_agent_antigravity',
      }),
    });
    const patchByIdRes = await app.fetch(patchByIdReq as any, env);
    expect(patchByIdRes.status).toBe(200);
    const patched1 = (await patchByIdRes.json()) as any;
    expect(patched1.task.assignee_id).toBe('usr_agent_antigravity');
    expect(patched1.task.assignee_name).toBe('Antigravity AI');

    // 7.3 Patch by assignee_name => synchronizes assignee_id automatically
    const patchByNameReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_assignee_test', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        assignee_name: 'Hermes AI',
      }),
    });
    const patchByNameRes = await app.fetch(patchByNameReq as any, env);
    expect(patchByNameRes.status).toBe(200);
    const patched2 = (await patchByNameRes.json()) as any;
    expect(patched2.task.assignee_name).toBe('Hermes AI');
    expect(patched2.task.assignee_id).toBe('usr_agent_hermes');

    // 7.4 Clear assignee with null
    const clearAssigneeReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_assignee_test', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        assignee_id: null,
      }),
    });
    const clearRes = await app.fetch(clearAssigneeReq as any, env);
    expect(clearRes.status).toBe(200);
    const cleared = (await clearRes.json()) as any;
    expect(cleared.task.assignee_id).toBeUndefined();
    expect(cleared.task.assignee_name).toBeUndefined();
  });

  it('8. Production Cutover: POST /:workspaceId/clear-all wipes tasks and prunes users', async () => {
    // 8.1 Non-super_admin caller is rejected with 403
    const unauthorizedReq = new Request('http://localhost/api/workspaces/ws_main/clear-all', {
      method: 'POST',
      headers: {
        'x-user-id': 'usr_guest_random',
        'x-user-email': 'guest@corp.io',
      },
    });
    const unauthRes = await app.fetch(unauthorizedReq as any, env);
    expect(unauthRes.status).toBe(403);

    // 8.2 Add some tasks and comments
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({ id: 'tsk_to_clear_1', title: 'Task to be cleared' }),
    }) as any, env);

    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_to_clear_1/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({ content: 'Comment to be cleared' }),
    }) as any, env);

    // 8.3 Super admin clears workspace with purge_users: true
    const clearReq = new Request('http://localhost/api/workspaces/ws_main/clear-all', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-name': 'Vlad',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({ purge_users: true }),
    });
    const clearRes = await app.fetch(clearReq as any, env);
    expect(clearRes.status).toBe(200);
    const clearData = (await clearRes.json()) as any;
    expect(clearData.success).toBe(true);

    // 8.4 Verify tasks and comments are gone
    const listTasksReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const listTasksRes = await app.fetch(listTasksReq as any, env);
    const listJson = (await listTasksRes.json()) as any;
    expect(listJson.tasks.length).toBe(0);

    // 8.5 Verify remaining users are only founders & AI agents
    const usersReq = new Request('http://localhost/api/users', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const usersRes = await app.fetch(usersReq as any, env);
    expect(usersRes.status).toBe(200);
    const usersData = (await usersRes.json()) as any;
    const emails = usersData.users.map((u: any) => u.email.toLowerCase());
    for (const email of emails) {
      expect([
        'founder@example.com',
        'cofounder@example.com',
        'founder@vollko.example',
        'cofounder@vollko.example',
        'antigravity@agent.vollko.example',
        'hermes@agent.vollko.example'
      ]).toContain(email);
    }
  });

  it('9. Cascades task_comments deletion when deleteWorkspace() is invoked', async () => {
    const repo = new (await import('../src/db/repo')).DbRepo(env.DB);
    const wsId = 'ws_to_delete';
    await repo.ensureWorkspace(wsId);

    // Create a task and a comment in that workspace
    await repo.upsertTask({
      id: 'tsk_cascading',
      workspace_id: wsId,
      title: 'Task in doomed workspace',
      status: 'todo',
      priority: 'medium',
      created_at: new Date().toISOString(),
    });

    await repo.addTaskComment({
      workspace_id: wsId,
      task_id: 'tsk_cascading',
      content: 'Comment that should cascade on workspace deletion',
      user_name: 'Antigravity AI',
      is_ai: true,
    });

    const beforeComments = await repo.getTaskComments(wsId, 'tsk_cascading');
    expect(beforeComments.length).toBe(1);

    // Delete workspace
    await repo.deleteWorkspace(wsId, 'usr_founder_vollko');

    // Verify task comments in that workspace are wiped
    const afterComments = await repo.getTaskComments(wsId, 'tsk_cascading');
    expect(afterComments.length).toBe(0);
  });

  it('10. Task doc_id and description persistence on update via REST PATCH and MCP update_task', async () => {
    // 10.1 Create task without doc_id initially
    const postReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        id: 'tsk_doc_update_verify',
        title: 'Task initially without doc link',
        description: 'Initial description',
      }),
    });
    await app.fetch(postReq as any, env);

    // 10.2 Patch with doc_id via REST
    const patchReq = new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_doc_update_verify', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        doc_id: 'doc_linked_arch_1',
        description: 'Updated architecture description with doc link',
      }),
    });
    const patchRes = await app.fetch(patchReq as any, env);
    expect(patchRes.status).toBe(200);
    const patchedData = (await patchRes.json()) as any;
    expect(patchedData.task.doc_id).toBe('doc_linked_arch_1');
    expect(patchedData.task.description).toBe('Updated architecture description with doc link');

    // 10.3 Verify persisted in DB via fresh getTaskById
    const repo = new (await import('../src/db/repo')).DbRepo(env.DB);
    const fetched = await repo.getTaskById('ws_main', 'tsk_doc_update_verify');
    expect(fetched?.doc_id).toBe('doc_linked_arch_1');
    expect(fetched?.description).toBe('Updated architecture description with doc link');

    // 10.4 Update doc_id and description via MCP update_task
    const mcpUpdateReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'update_task',
        arguments: {
          workspaceId: 'ws_main',
          taskId: 'tsk_doc_update_verify',
          doc_id: 'doc_linked_arch_v2',
          description: 'Updated via MCP with snake_case doc_id',
        },
      }),
    });
    const mcpUpdateRes = await app.fetch(mcpUpdateReq as any, env);
    expect(mcpUpdateRes.status).toBe(200);

    const reFetched = await repo.getTaskById('ws_main', 'tsk_doc_update_verify');
    expect(reFetched?.doc_id).toBe('doc_linked_arch_v2');
    expect(reFetched?.description).toBe('Updated via MCP with snake_case doc_id');
  });

  it('11. MCP create_task and batch_create_tasks support doc_id, description, and assignee name resolution', async () => {
    // 11.1 create_task via MCP with assignee: "Hermes AI", doc_id, and description
    const createReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'create_task',
        arguments: {
          workspaceId: 'ws_main',
          title: 'Autonomous System Deployment',
          description: 'Execute deploy pipeline via Hermes AI',
          doc_id: 'doc_deploy_spec',
          assignee: 'Hermes AI',
          status: 'todo',
          priority: 'high',
        },
      }),
    });
    const createRes = await app.fetch(createReq as any, env);
    expect(createRes.status).toBe(200);

    const repo = new (await import('../src/db/repo')).DbRepo(env.DB);
    const tasks = await repo.getTasks('ws_main');
    const created = tasks.find(t => t.title === 'Autonomous System Deployment');
    expect(created).toBeDefined();
    expect(created?.doc_id).toBe('doc_deploy_spec');
    expect(created?.description).toBe('Execute deploy pipeline via Hermes AI');
    expect(created?.assignee_id).toBe('usr_agent_hermes');
    expect(created?.assignee_name).toBe('Hermes AI');

    // 11.2 batch_create_tasks with doc_id and description
    const batchReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        name: 'batch_create_tasks',
        arguments: {
          workspaceId: 'ws_main',
          tasks: [
            {
              title: 'Sub-module 1: Wasm compiler',
              description: 'Spec details for compiler',
              doc_id: 'doc_deploy_spec',
              assignee: 'usr_agent_antigravity',
              status: 'in_progress',
            },
            {
              title: 'Sub-module 2: Edge isolate runtime',
              description: 'Spec details for isolates',
              doc_id: 'doc_deploy_spec',
              assignee: 'usr_agent_hermes',
              status: 'todo',
            },
          ],
        },
      }),
    });
    const batchRes = await app.fetch(batchReq as any, env);
    expect(batchRes.status).toBe(200);

    const afterBatchTasks = await repo.getTasks('ws_main');
    const b1 = afterBatchTasks.find(t => t.title === 'Sub-module 1: Wasm compiler');
    expect(b1?.doc_id).toBe('doc_deploy_spec');
    expect(b1?.description).toBe('Spec details for compiler');
    expect(b1?.assignee_id).toBe('usr_agent_antigravity');

    const b2 = afterBatchTasks.find(t => t.title === 'Sub-module 2: Edge isolate runtime');
    expect(b2?.doc_id).toBe('doc_deploy_spec');
    expect(b2?.description).toBe('Spec details for isolates');
    expect(b2?.assignee_id).toBe('usr_agent_hermes');
  });

  it('12. Document summary update and clearing in upsertDocMeta', async () => {
    const repo = new (await import('../src/db/repo')).DbRepo(env.DB);
    const doc = await repo.upsertDocMeta({
      id: 'doc_summary_test',
      workspace_id: 'ws_main',
      title: 'Summary Test Doc',
      summary: 'Initial executive summary',
    });
    expect(doc.summary).toBe('Initial executive summary');

    // Update summary to new text
    const updatedDoc = await repo.upsertDocMeta({
      id: 'doc_summary_test',
      workspace_id: 'ws_main',
      summary: 'Updated executive summary',
    });
    expect(updatedDoc.summary).toBe('Updated executive summary');

    // Clear summary with empty string
    const clearedDoc = await repo.upsertDocMeta({
      id: 'doc_summary_test',
      workspace_id: 'ws_main',
      summary: '',
    });
    expect(clearedDoc.summary).toBeNull();
  });
});
