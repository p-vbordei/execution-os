import { Hono } from 'hono';
import type { Env, UserSession } from '../types';
import { DbRepo } from '../db/repo';
import { cleanPrototypes, sanitizeString } from '../utils/security';
import { ALL_MCP_TOOLS } from './tools-catalog';
import { handleToolCall, getOrgRepo, getFeedbackRepo, getCalendarRepo } from './handlers';
import { buildDefaultRocksData } from '../rest/rocks';
import { buildDefaultScorecardData } from '../rest/scorecards';

export const mcpRouter = new Hono<{
  Bindings: Env;
  Variables: { user: UserSession; repo: DbRepo };
}>();

// Tool and Resource definitions compliant with MCP specification (2024-11-05)
const MCP_MANIFEST = {
  protocolVersion: '2024-11-05',
  serverInfo: {
    name: 'pmtool-isolates-mcp',
    version: '2.0.0',
  },
  capabilities: {
    resources: { subscribe: false, listChanged: false },
    tools: { listChanged: false },
  },
};

// Helper: generate full resources list
async function getResourcesList(repo: DbRepo, user: UserSession) {
  const workspaces = await repo.getUserWorkspaces(user.id);
  const resources: any[] = [
    {
      uri: 'pmtool://workspaces',
      name: 'All Workspaces',
      mimeType: 'application/json',
      description: 'List of workspaces the current user belongs to',
    },
  ];

  for (const ws of workspaces) {
    resources.push({
      uri: `pmtool://workspace/${ws.id}/docs`,
      name: `Docs in ${ws.name}`,
      mimeType: 'application/json',
      description: `List of pages and edgeless boards in workspace ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://tasks/${ws.id}`,
      name: `Tasks in ${ws.name}`,
      mimeType: 'application/json',
      description: `Task board and status in workspace ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://summary/${ws.id}`,
      name: `Summary of ${ws.name}`,
      mimeType: 'application/json',
      description: `Executive summary and task analytics for ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://rocks/${ws.id}`,
      name: `EOS Rocks in ${ws.name}`,
      mimeType: 'application/json',
      description: `Quarterly priorities and rock milestones for ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://scorecard/${ws.id}`,
      name: `Scorecard in ${ws.name}`,
      mimeType: 'application/json',
      description: `Weekly KPI scorecard measurables and targets for ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://meetings/${ws.id}`,
      name: `Meetings in ${ws.name}`,
      mimeType: 'application/json',
      description: `Level 10 meetings, agenda sections, and to-dos for ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://org/${ws.id}`,
      name: `Accountability Chart in ${ws.name}`,
      mimeType: 'application/json',
      description: `EOS organization hierarchy, seats, and roles in ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://people-analyzer/${ws.id}`,
      name: `People Analyzer in ${ws.name}`,
      mimeType: 'application/json',
      description: `Core Values alignment and GWC ratings in ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://surveys/${ws.id}`,
      name: `Pulse Surveys in ${ws.name}`,
      mimeType: 'application/json',
      description: `Anonymous employee pulse surveys in ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://calendar/${ws.id}`,
      name: `Calendar Events in ${ws.name}`,
      mimeType: 'application/json',
      description: `Scheduled team events and availability in ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://tags/${ws.id}`,
      name: `Universal Tags in ${ws.name}`,
      mimeType: 'application/json',
      description: `Universal tag dictionary and taxonomy tree for ${ws.name}`,
    });
    resources.push({
      uri: `pmtool://team/${ws.id}`,
      name: `Team Members in ${ws.name}`,
      mimeType: 'application/json',
      description: `Registered team members, roles, and AI agents in ${ws.name}`,
    });
  }

  return resources;
}

// Helper: read resource by URI
async function readResourceByUri(uri: string, repo: DbRepo, user: UserSession, env: Env) {
  if (uri === 'pmtool://workspaces') {
    const workspaces = await repo.getUserWorkspaces(user.id);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(workspaces, null, 2) }];
  }

  const wsDocsMatch = uri.match(/^pmtool:\/\/workspace\/([^/]+)\/docs$/);
  if (wsDocsMatch) {
    const wsId = sanitizeString(wsDocsMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const docs = await repo.getWorkspaceDocs(wsId);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(docs, null, 2) }];
  }

  const tasksMatch = uri.match(/^pmtool:\/\/tasks\/([^/]+)$/);
  if (tasksMatch) {
    const wsId = sanitizeString(tasksMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const tasks = await repo.getTasks(wsId);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(tasks, null, 2) }];
  }

  const summaryMatch = uri.match(/^pmtool:\/\/summary\/([^/]+)$/);
  if (summaryMatch) {
    const wsId = sanitizeString(summaryMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const tasks = await repo.getTasks(wsId);
    const total = tasks.length;
    const done = tasks.filter(t => t.status === 'done').length;
    const inProgress = tasks.filter(t => t.status === 'in_progress').length;
    const todo = tasks.filter(t => t.status === 'todo' || t.status === 'backlog').length;
    const urgent = tasks.filter(t => t.priority === 'urgent').length;
    const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;

    const summary = {
      workspaceId: wsId,
      workspaceName: ws.name,
      totalTasks: total,
      completedTasks: done,
      inProgressTasks: inProgress,
      todoTasks: todo,
      urgentTasks: urgent,
      completionRate: `${completionRate}%`,
      activeTasks: tasks.filter(t => t.status !== 'done').map(t => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assignee: t.assignee_name || 'Unassigned',
        swimlane: t.swimlane,
      })),
    };

    return [{ uri, mimeType: 'application/json', text: JSON.stringify(summary, null, 2) }];
  }

  const rocksMatch = uri.match(/^pmtool:\/\/rocks\/([^/]+)$/);
  if (rocksMatch) {
    const wsId = sanitizeString(rocksMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const record = await repo.getWorkspaceRocks(wsId, 'leadership');
    const data = record ? JSON.parse(record.data) : buildDefaultRocksData('leadership');
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }];
  }

  const scorecardMatch = uri.match(/^pmtool:\/\/scorecard\/([^/]+)$/);
  if (scorecardMatch) {
    const wsId = sanitizeString(scorecardMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const record = await repo.getWorkspaceScorecard(wsId, 'leadership');
    const data = record ? JSON.parse(record.data) : buildDefaultScorecardData('leadership');
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }];
  }

  const meetingsMatch = uri.match(/^pmtool:\/\/meetings\/([^/]+)$/);
  if (meetingsMatch) {
    const wsId = sanitizeString(meetingsMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const meetings = await repo.getWorkspaceMeetings(wsId);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(meetings, null, 2) }];
  }

  const orgMatch = uri.match(/^pmtool:\/\/org\/([^/]+)$/);
  if (orgMatch) {
    const wsId = sanitizeString(orgMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const orgRepo = getOrgRepo(env);
    const primary = await orgRepo.getPrimaryChart(wsId);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(primary, null, 2) }];
  }

  const peopleMatch = uri.match(/^pmtool:\/\/people-analyzer\/([^/]+)$/);
  if (peopleMatch) {
    const wsId = sanitizeString(peopleMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const fbRepo = getFeedbackRepo(env);
    const evals = await fbRepo.listEvaluations(wsId);
    const bar = await fbRepo.getBarStandard(wsId);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify({ bar, evals }, null, 2) }];
  }

  const surveysMatch = uri.match(/^pmtool:\/\/surveys\/([^/]+)$/);
  if (surveysMatch) {
    const wsId = sanitizeString(surveysMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const fbRepo = getFeedbackRepo(env);
    const surveys = await fbRepo.listSurveys(wsId);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(surveys, null, 2) }];
  }

  const calendarMatch = uri.match(/^pmtool:\/\/calendar\/([^/]+)$/);
  if (calendarMatch) {
    const wsId = sanitizeString(calendarMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const calRepo = getCalendarRepo(env);
    const events = await calRepo.listEventsByCalendar('primary_calendar');
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(events, null, 2) }];
  }

  const tagsMatch = uri.match(/^pmtool:\/\/tags\/([^/]+)$/);
  if (tagsMatch) {
    const wsId = sanitizeString(tagsMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const tasks = await repo.getTasks(wsId);
    const tagCounts: Record<string, number> = {};
    for (const t of tasks) {
      try {
        const tags = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []);
        for (const tg of tags) tagCounts[tg] = (tagCounts[tg] || 0) + 1;
      } catch {}
    }
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(tagCounts, null, 2) }];
  }

  const teamMatch = uri.match(/^pmtool:\/\/team\/([^/]+)$/);
  if (teamMatch) {
    const wsId = sanitizeString(teamMatch[1], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');
    const members = await repo.getWorkspaceMembers(wsId);
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(members, null, 2) }];
  }

  const docMatch = uri.match(/^pmtool:\/\/doc\/([^/]+)\/([^/]+)$/);
  if (docMatch) {
    const wsId = sanitizeString(docMatch[1], 100);
    const docId = sanitizeString(docMatch[2], 100);
    const ws = await repo.getWorkspaceById(wsId, user.id);
    if (!ws) throw new Error('Workspace not found or unauthorized');

    const meta = await repo.getDocMeta(wsId, docId);
    if (!meta) throw new Error(`Document ${docId} not found`);
    let docText = '';
    if (env.WORKSPACE_SYNC) {
      try {
        const doId = (env.WORKSPACE_SYNC as any).idFromName(wsId);
        const stub = (env.WORKSPACE_SYNC as any).get(doId);
        const res = await (stub as any).fetch(new Request(`http://internal/doc-content?docId=${encodeURIComponent(docId)}`));
        if (res.ok) {
          const resBody: any = await res.json();
          docText = resBody.text || '';
        }
      } catch (e) {}
    }

    return [{
      uri,
      mimeType: 'text/markdown',
      text: `# ${meta?.title || 'Doc'}\n\nMode: ${meta?.mode || 'page'}\n\n${docText}`,
    }];
  }

  throw new Error(`Resource URI not found: ${uri}`);
}

// 1. GET /manifest - MCP handshake & capabilities
mcpRouter.get('/manifest', (c) => {
  return c.json(MCP_MANIFEST);
});

// 2. GET /resources/list - List all accessible resources
mcpRouter.get('/resources/list', async (c) => {
  try {
    const repo = c.get('repo');
    const user = c.get('user');
    const resources = await getResourcesList(repo, user);
    return c.json({ resources });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to list MCP resources' }, 500);
  }
});

// 3. GET /resources/read - Read resource by URI
mcpRouter.get('/resources/read', async (c) => {
  const uri = c.req.query('uri');
  if (!uri || typeof uri !== 'string' || uri.length > 2048) {
    return c.json({ error: 'Missing or invalid uri parameter' }, 400);
  }

  try {
    const repo = c.get('repo');
    const user = c.get('user');
    const env = c.env;
    const contents = await readResourceByUri(uri, repo, user, env);
    return c.json({ contents });
  } catch (err: any) {
    const msg = err?.message || 'Internal MCP resource reading error';
    const status = (msg.includes('not found') || msg.includes('not recognized')) ? 404 : msg.includes('unauthorized') ? 403 : 500;
    return c.json({ error: msg }, status as any);
  }
});

// 4. GET /tools/list - List tools available for AI agents
mcpRouter.get('/tools/list', (c) => {
  return c.json({ tools: ALL_MCP_TOOLS });
});

// 5. POST /tools/call - Execute an MCP tool (REST style)
mcpRouter.post('/tools/call', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ isError: true, content: [{ type: 'text', text: 'Invalid JSON request body' }] }, 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ isError: true, content: [{ type: 'text', text: 'Invalid JSON request body' }] }, 400);
  }

  const { name, arguments: rawArgs } = body;
  if (!name || typeof name !== 'string') {
    return c.json({ isError: true, content: [{ type: 'text', text: 'Tool name is required' }] }, 400);
  }

  const repo = c.get('repo');
  const user = c.get('user');
  const env = c.env;

  const result = await handleToolCall(name, rawArgs || {}, { repo, user, env });
  return c.json(result);
});

// 6. JSON-RPC 2.0 Dispatcher (supports POST / and POST /rpc)
async function handleJsonRpc(body: any, repo: DbRepo, user: UserSession, env: Env): Promise<any> {
  // If request is not standard JSON-RPC 2.0, treat as direct tool invocation
  if (!body || body.jsonrpc !== '2.0') {
    const { name, arguments: rawArgs } = body || {};
    if (name) {
      return await handleToolCall(name, rawArgs || {}, { repo, user, env });
    }
    return {
      jsonrpc: '2.0',
      id: body?.id ?? null,
      error: { code: -32600, message: 'Invalid Request: Expected JSON-RPC 2.0 object' },
    };
  }

  const { id, method, params } = body;

  switch (method) {
    case 'initialize': {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: MCP_MANIFEST.serverInfo,
          capabilities: MCP_MANIFEST.capabilities,
        },
      };
    }

    case 'notifications/initialized': {
      return null;
    }

    case 'ping': {
      return { jsonrpc: '2.0', id, result: {} };
    }

    case 'tools/list': {
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: ALL_MCP_TOOLS },
      };
    }

    case 'tools/call': {
      const { name, arguments: toolArgs } = params || {};
      const toolRes = await handleToolCall(name, toolArgs || {}, { repo, user, env });
      return {
        jsonrpc: '2.0',
        id,
        result: toolRes,
      };
    }

    case 'resources/list': {
      const resources = await getResourcesList(repo, user);
      return {
        jsonrpc: '2.0',
        id,
        result: { resources },
      };
    }

    case 'resources/read': {
      const uri = params?.uri;
      try {
        const contents = await readResourceByUri(uri, repo, user, env);
        return {
          jsonrpc: '2.0',
          id,
          result: { contents },
        };
      } catch (err: any) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: err?.message || 'Resource read error' },
        };
      }
    }

    default: {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
    }
  }
}

// POST / and POST /rpc - Standard MCP JSON-RPC 2.0 Endpoints
mcpRouter.post('/', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  const repo = c.get('repo');
  const user = c.get('user');
  const env = c.env;

  const res = await handleJsonRpc(body, repo, user, env);
  if (res === null) {
    return new Response(null, { status: 204 });
  }
  return c.json(res);
});

mcpRouter.post('/rpc', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  const repo = c.get('repo');
  const user = c.get('user');
  const env = c.env;

  const res = await handleJsonRpc(body, repo, user, env);
  if (res === null) {
    return new Response(null, { status: 204 });
  }
  return c.json(res);
});

// 7. GET /sse - Server-Sent Events MCP Transport
mcpRouter.get('/sse', (c) => {
  const sessionId = `ses_${Math.random().toString(36).substring(2, 10)}`;
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      controller.enqueue(encoder.encode(`event: endpoint\ndata: /mcp/messages?sessionId=${sessionId}\n\n`));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
});

// 8. POST /messages - Message handler for SSE sessions
mcpRouter.post('/messages', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  const repo = c.get('repo');
  const user = c.get('user');
  const env = c.env;

  const res = await handleJsonRpc(body, repo, user, env);
  if (res === null) {
    return new Response(null, { status: 204 });
  }
  return c.json(res);
});
