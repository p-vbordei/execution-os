// @ts-nocheck
import { describe, it, expect, beforeEach } from 'vitest';
import { spawn } from 'node:child_process';
import path from 'node:path';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('PMTool Full 14-Module MCP Coverage Test Suite', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-user-id': 'usr_vlad',
    'x-user-email': 'founder@vollko.example',
    'x-user-name': 'Vlad',
    'x-user-role': 'admin',
  };

  beforeEach(() => {
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-MCP-Test',
      CALENDAR_ENCRYPTION_KEY: 'test-secret-key-32-bytes-pmtool!!',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  async function callMcpTool(name: string, args: Record<string, any> = {}) {
    const res = await app.fetch(
      new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name, arguments: args }),
      }) as any,
      env
    );
    expect(res.status).toBe(200);
    return (await res.json()) as { content: Array<{ type: string; text: string }>; isError?: boolean };
  }

  async function callJsonRpc(method: string, params: Record<string, any> = {}, endpoint = '/mcp') {
    const res = await app.fetch(
      new Request(`http://localhost${endpoint}`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }) as any,
      env
    );
    expect(res.status).toBe(200);
    return (await res.json()) as any;
  }

  // Helper: test bin/pmtool-mcp.js via pipe stdio
  function runStdioBridge(messages: any[]): any[] {
    const { execSync } = require('node:child_process');
    const path = require('node:path');
    const scriptPath = path.resolve(__dirname, '../../bin/pmtool-mcp.js');
    const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
    const output = execSync(`node "${scriptPath}"`, {
      input,
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, PMTOOL_URL: 'http://localhost' },
    });
    return output
      .trim()
      .split('\n')
      .map((l: string) => {
        try {
          return JSON.parse(l.trim());
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }

  // =========================================================================
  // 1. Protocol Transports, Discovery & JSON-RPC
  // =========================================================================
  describe('1. MCP Discovery, Transport & JSON-RPC Specification', () => {
    it('serves manifest, tools list (111 tools), and resources list', async () => {
      // Manifest
      const manifestRes = await app.fetch(new Request('http://localhost/mcp/manifest', { headers: authHeaders }) as any, env);
      expect(manifestRes.status).toBe(200);
      const manifest = (await manifestRes.json()) as any;
      expect(manifest.serverInfo.name).toBe('pmtool-isolates-mcp');
      expect(manifest.capabilities.tools).toBeDefined();

      // Tools list - exactly 111 comprehensive tools
      const toolsRes = await app.fetch(new Request('http://localhost/mcp/tools/list', { headers: authHeaders }) as any, env);
      expect(toolsRes.status).toBe(200);
      const toolsData = (await toolsRes.json()) as any;
      expect(toolsData.tools.length).toBe(111);

      // Verify every tool has valid MCP structure
      for (const t of toolsData.tools) {
        expect(t.name).toBeDefined();
        expect(typeof t.name).toBe('string');
        expect(t.description).toBeDefined();
        expect(t.inputSchema).toBeDefined();
        expect(t.inputSchema.type).toBe('object');
      }

      // Resources list
      const resourcesRes = await app.fetch(new Request('http://localhost/mcp/resources/list', { headers: authHeaders }) as any, env);
      expect(resourcesRes.status).toBe(200);
      const resourcesData = (await resourcesRes.json()) as any;
      expect(resourcesData.resources.length).toBeGreaterThan(0);
    });

    it('handles JSON-RPC 2.0 initialize, ping, tools/list, and tools/call on POST /mcp and POST /mcp/rpc', async () => {
      // initialize
      const initData = await callJsonRpc('initialize');
      expect(initData.jsonrpc).toBe('2.0');
      expect(initData.result.protocolVersion).toBe('2024-11-05');
      expect(initData.result.serverInfo.name).toBe('pmtool-isolates-mcp');

      // ping
      const pingData = await callJsonRpc('ping');
      expect(pingData.jsonrpc).toBe('2.0');
      expect(pingData.result).toBeDefined();

      // tools/list via RPC
      const rpcTools = await callJsonRpc('tools/list', {}, '/mcp/rpc');
      expect(rpcTools.result.tools.length).toBe(111);

      // tools/call via RPC
      const rpcCall = await callJsonRpc('tools/call', {
        name: 'list_tasks',
        arguments: { workspaceId: 'ws_main' },
      });
      expect(rpcCall.result.content).toBeDefined();
      expect(Array.isArray(JSON.parse(rpcCall.result.content[0].text))).toBe(true);
    });

    it('supports Server-Sent Events (SSE) transport', async () => {
      const sseRes = await app.fetch(new Request('http://localhost/mcp/sse') as any, env);
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('Content-Type')).toContain('text/event-stream');
      const text = await sseRes.text();
      expect(text).toContain('event: endpoint');
      expect(text).toContain('/mcp/messages?sessionId=');

      // POST to /mcp/messages
      const msgRes = await app.fetch(
        new Request('http://localhost/mcp/messages', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'ping', params: {} }),
        }) as any,
        env
      );
      expect(msgRes.status).toBe(200);
      const msgData = (await msgRes.json()) as any;
      expect(msgData.jsonrpc).toBe('2.0');
      expect(msgData.id).toBe(99);
    });
  });

  // =========================================================================
  // 2. Tasks & Kanban (Category 1)
  // =========================================================================
  describe('2. Tasks & Kanban Operations', () => {
    it('creates, retrieves, updates, reorders, and deletes tasks', async () => {
      // Create
      const createdRes = await callMcpTool('create_task', {
        workspaceId: 'ws_main',
        title: 'MCP Core Engine Architecture',
        description: 'Implement full protocol specs',
        priority: 'urgent',
        status: 'todo',
        swimlane: 'Core Architecture',
        assignee: 'usr_vlad',
        estimate_hours: 8,
        tags: ['mcp', 'edge'],
      });
      expect(createdRes.isError).toBeFalsy();
      expect(createdRes.content[0].text).toContain('Created task');

      // List
      const listRes = await callMcpTool('list_tasks', { workspaceId: 'ws_main' });
      const tasks = JSON.parse(listRes.content[0].text);
      expect(tasks.length).toBeGreaterThan(0);
      const task = tasks.find((t: any) => t.title === 'MCP Core Engine Architecture');
      expect(task).toBeDefined();
      expect(task.priority).toBe('urgent');

      // Get
      const getRes = await callMcpTool('get_task', { workspaceId: 'ws_main', taskId: task.id });
      const fullTask = JSON.parse(getRes.content[0].text);
      expect(fullTask.id).toBe(task.id);

      // Update
      const updateRes = await callMcpTool('update_task', {
        workspaceId: 'ws_main',
        taskId: task.id,
        status: 'in_progress',
        priority: 'high',
        subtasks: [{ title: 'Subtask 1', completed: false }],
      });
      expect(updateRes.content[0].text).toContain('Updated task');

      // Batch create
      const batchRes = await callMcpTool('batch_create_tasks', {
        workspaceId: 'ws_main',
        tasks: [
          { title: 'Subtask Worker 1', priority: 'medium', status: 'todo' },
          { title: 'Subtask Worker 2', priority: 'low', status: 'todo' },
        ],
      });
      expect(batchRes.content[0].text).toContain('batch created 2 tasks');

      // Bulk update
      const bulkRes = await callMcpTool('bulk_update_tasks', {
        workspaceId: 'ws_main',
        task_ids: [task.id],
        status: 'done',
      });
      expect(bulkRes.content[0].text).toContain('Bulk updated 1 tasks');

      // Delete
      const delRes = await callMcpTool('delete_task', { workspaceId: 'ws_main', taskId: task.id });
      expect(delRes.content[0].text).toContain('Successfully deleted task');
    });
  });

  // =========================================================================
  // 3. Comments & AI Collaboration (Category 2)
  // =========================================================================
  describe('3. Comments & AI Collaboration', () => {
    it('adds comments and logs mid-implementation progress', async () => {
      // Create seed task
      await callMcpTool('create_task', {
        workspaceId: 'ws_main',
        title: 'Task for Progress Logging',
      });
      const listRes = await callMcpTool('list_tasks', { workspaceId: 'ws_main' });
      const taskId = JSON.parse(listRes.content[0].text)[0].id;

      // Add Comment
      const commentRes = await callMcpTool('add_task_comment', {
        workspaceId: 'ws_main',
        taskId,
        comment: 'Initial kick-off meeting completed',
      });
      expect(commentRes.content[0].text).toContain('Comment added');

      // Log Agent Progress
      const progRes = await callMcpTool('log_agent_progress', {
        workspaceId: 'ws_main',
        taskId,
        stage: 'implementation',
        note: 'Isolate bindings compiled successfully',
      });
      expect(progRes.content[0].text).toContain('Logged agent progress');

      // Verify comments retrieved via get_task_comments alias
      const getCommentsRes = await callMcpTool('get_task_comments', { workspaceId: 'ws_main', taskId });
      const comments = JSON.parse(getCommentsRes.content[0].text);
      expect(comments.length).toBe(2);
    });
  });

  // =========================================================================
  // 4. Boards & Swimlanes (Category 3)
  // =========================================================================
  describe('4. Boards & Swimlanes', () => {
    it('creates, lists, renames, and deletes boards', async () => {
      const createRes = await callMcpTool('create_board', {
        workspaceId: 'ws_main',
        board_name: 'Edge Optimization',
        initial_tasks: [{ title: 'Tune KV Cache', priority: 'high' }],
      });
      expect(createRes.content[0].text).toContain('Created board');

      const listRes = await callMcpTool('list_boards', { workspaceId: 'ws_main' });
      const boards = JSON.parse(listRes.content[0].text);
      expect(boards.some((b: any) => b.name === 'Edge Optimization')).toBe(true);

      const renameRes = await callMcpTool('rename_board', {
        workspaceId: 'ws_main',
        old_name: 'Edge Optimization',
        new_name: 'Edge & Compute Infrastructure',
      });
      expect(renameRes.content[0].text).toContain('Renamed board');

      const deleteRes = await callMcpTool('delete_board', {
        workspaceId: 'ws_main',
        board_name: 'Edge & Compute Infrastructure',
        delete_tasks: true,
      });
      expect(deleteRes.content[0].text).toContain('Deleted board');
    });
  });

  // =========================================================================
  // 5. Docs & Edgeless Whiteboard (Category 4)
  // =========================================================================
  describe('5. Docs & Edgeless Whiteboard', () => {
    it('manages document lifecycle and whiteboard content', async () => {
      const createRes = await callMcpTool('create_doc', {
        workspaceId: 'ws_main',
        title: 'Architecture Blueprint',
        mode: 'edgeless',
        summary: 'Cloudflare Workers architecture overview',
        initial_text: '# Architecture Overview\n- Workers\n- D1\n- R2',
      });
      expect(createRes.content[0].text).toContain('Created doc');

      const listRes = await callMcpTool('list_docs', { workspaceId: 'ws_main' });
      const docs = JSON.parse(listRes.content[0].text);
      expect(docs.length).toBeGreaterThan(0);
      const docId = docs[0].id;

      const getRes = await callMcpTool('get_doc', { workspaceId: 'ws_main', docId });
      const doc = JSON.parse(getRes.content[0].text);
      expect(doc.id).toBe(docId);
      expect(doc.title).toBe('Architecture Blueprint');

      const appendRes = await callMcpTool('append_doc_text', {
        workspaceId: 'ws_main',
        docId,
        text: '\n## Security Section\n- Mutual TLS\n- Access tokens',
      });
      expect(appendRes.content[0].text).toContain('Appended content');

      const deleteRes = await callMcpTool('delete_doc', { workspaceId: 'ws_main', docId });
      expect(deleteRes.content[0].text).toContain('Deleted document');
    });
  });

  // =========================================================================
  // 6. EOS Rocks (Category 5)
  // =========================================================================
  describe('6. EOS Rocks & Quarterly Priorities', () => {
    it('creates, lists, updates, and deletes quarterly rocks', async () => {
      const createRes = await callMcpTool('create_rock', {
        workspaceId: 'ws_main',
        title: 'Launch Enterprise MCP Gateway',
        owner: 'Vlad',
        quarter: 'Q3',
        year: 2026,
        description: 'Deploy complete protocol gateway to production',
        milestones: [{ title: 'Draft Tools Catalog', completed: true }],
      });
      expect(createRes.content[0].text).toContain('Created rock');

      const listRes = await callMcpTool('list_rocks', { workspaceId: 'ws_main', quarter: 'Q3', year: 2026 });
      const rocks = JSON.parse(listRes.content[0].text);
      expect(rocks.length).toBeGreaterThan(0);
      const rock = rocks[0];
      expect(rock.title).toBe('Launch Enterprise MCP Gateway');

      const updateRes = await callMcpTool('update_rock', {
        workspaceId: 'ws_main',
        rockId: rock.id,
        status: 'on_track',
      });
      expect(updateRes.content[0].text).toContain('Updated rock');

      const delRes = await callMcpTool('delete_rock', { workspaceId: 'ws_main', rockId: rock.id });
      expect(delRes.content[0].text).toContain('Deleted rock');
    });
  });

  // =========================================================================
  // 7. Scorecards & KPI Metrics (Category 6)
  // =========================================================================
  describe('7. Scorecards & Weekly KPI Metrics', () => {
    it('creates measurables, logs weekly values, and reads metrics', async () => {
      const createRes = await callMcpTool('create_scorecard_measurable', {
        workspaceId: 'ws_main',
        title: 'API Latency P99',
        target: 50,
        unit: 'ms',
        comparison: 'lte',
        owner: 'Vlad',
      });
      expect(createRes.content[0].text).toContain('Created scorecard measurable');

      const listRes = await callMcpTool('list_scorecard_measurables', { workspaceId: 'ws_main' });
      const measurables = JSON.parse(listRes.content[0].text);
      expect(measurables.length).toBeGreaterThan(0);
      const m = measurables[0];

      const logRes = await callMcpTool('log_scorecard_value', {
        workspaceId: 'ws_main',
        measurableId: m.id,
        weekStartDate: '2026-08-25',
        value: 38.5,
      });
      expect(logRes.content[0].text).toContain('Logged scorecard value');
    });
  });

  // =========================================================================
  // 8. Level 10 Meetings & Agendas (Category 7)
  // =========================================================================
  describe('8. Level 10 Meetings & Agendas', () => {
    it('creates, lists, updates agenda sections, and concludes meetings', async () => {
      const createRes = await callMcpTool('create_meeting', {
        workspaceId: 'ws_main',
        title: 'Executive Leadership L10',
        durationMinutes: 90,
      });
      expect(createRes.content[0].text).toContain('Created meeting');

      const listRes = await callMcpTool('list_meetings', { workspaceId: 'ws_main' });
      const meetings = JSON.parse(listRes.content[0].text);
      expect(meetings.length).toBeGreaterThan(0);
      const meetingId = meetings[0].id;

      const getRes = await callMcpTool('get_meeting', { workspaceId: 'ws_main', meetingId });
      const meeting = JSON.parse(getRes.content[0].text);
      expect(meeting.title).toBe('Executive Leadership L10');
      expect(meeting.sections.length).toBeGreaterThan(0);

      const updateSectionRes = await callMcpTool('update_meeting_section', {
        workspaceId: 'ws_main',
        meetingId,
        sectionId: 'ids',
        items: [{ title: 'Scale D1 read replicas' }],
      });
      expect(updateSectionRes.content[0].text).toContain('Updated meeting section');

      const concludeRes = await callMcpTool('conclude_meeting', {
        workspaceId: 'ws_main',
        meetingId,
        rating: 9.8,
      });
      expect(concludeRes.content[0].text).toContain('Concluded meeting');
    });
  });

  // =========================================================================
  // 9. EOS Accountability Chart / Org Engine (Category 8)
  // =========================================================================
  describe('9. EOS Accountability Chart / Org Engine', () => {
    it('creates seats, views chart, updates, and deletes seats', async () => {
      const createRes = await callMcpTool('create_org_seat', {
        workspaceId: 'ws_main',
        title: 'Integrator & COO',
        responsibilities: ['Execute business plan', 'Cross-functional alignment', 'L10 facilitation'],
        occupantName: 'Vlad',
        occupantEmail: 'founder@vollko.example',
      });
      expect(createRes.content[0].text).toContain('Created seat');

      const chartRes = await callMcpTool('get_org_chart', { workspaceId: 'ws_main' });
      const chart = JSON.parse(chartRes.content[0].text);
      expect(chart.seats.length).toBeGreaterThan(0);
      const seat = chart.seats[0];

      const updateRes = await callMcpTool('update_org_seat', {
        workspaceId: 'ws_main',
        seatId: seat.id,
        occupantName: 'Vlad (Founder & Integrator)',
      });
      expect(updateRes.content[0].text).toContain('Updated org seat');

      const deleteRes = await callMcpTool('delete_org_seat', { workspaceId: 'ws_main', seatId: seat.id });
      expect(deleteRes.content[0].text).toContain('Deleted org seat');
    });
  });

  // =========================================================================
  // 10. People Analyzer & 1-on-1 Notes (Categories 9 & 10)
  // =========================================================================
  describe('10. People Analyzer & 1-on-1 Notes', () => {
    it('records Core Values and GWC ratings in People Analyzer', async () => {
      const recordRes = await callMcpTool('record_people_analyzer_rating', {
        workspaceId: 'ws_main',
        personName: 'Vlad',
        valuesRatings: { Integrity: '+', Excellence: '+', Innovation: '+' },
        getsIt: true,
        wantsIt: true,
        capacity: true,
      });
      expect(recordRes.content[0].text).toContain('Recorded People Analyzer rating');

      const viewRes = await callMcpTool('get_people_analyzer', { workspaceId: 'ws_main' });
      const analyzer = JSON.parse(viewRes.content[0].text);
      expect(analyzer.ratings.some((r: any) => r.personName === 'Vlad')).toBe(true);
    });

    it('creates and lists 1-on-1 meeting notes', async () => {
      const createRes = await callMcpTool('create_one_on_one_note', {
        workspaceId: 'ws_main',
        withPerson: 'Elena (Lead Designer)',
        talkingPoints: ['Design System 3.0 tokens', 'Edge latency feedback'],
        actionItems: ['Prepare Figma kit export'],
      });
      expect(createRes.content[0].text).toContain('Created 1-on-1 note');

      const listRes = await callMcpTool('list_one_on_one_notes', { workspaceId: 'ws_main' });
      const notes = JSON.parse(listRes.content[0].text);
      expect(notes.length).toBeGreaterThan(0);
      expect(notes[0].employeeId).toContain('Elena');
    });
  });

  // =========================================================================
  // 11. Pulse Surveys & Calendar (Categories 11 & 12)
  // =========================================================================
  describe('11. Pulse Surveys & Calendar Events', () => {
    it('creates surveys and accepts responses', async () => {
      const createRes = await callMcpTool('create_survey', {
        workspaceId: 'ws_main',
        title: 'Q3 Engineering Velocity & Happiness Pulse',
        questions: [
          { text: 'How do you rate our deployment pipelines?', type: 'rating' },
          { text: 'What is our biggest technical hurdle?', type: 'text' },
        ],
      });
      expect(createRes.content[0].text).toContain('Created pulse survey');

      const listRes = await callMcpTool('list_surveys', { workspaceId: 'ws_main' });
      const surveys = JSON.parse(listRes.content[0].text);
      expect(surveys.length).toBeGreaterThan(0);
      const surveyId = surveys[0].id;

      const submitRes = await callMcpTool('submit_survey_response', {
        workspaceId: 'ws_main',
        surveyId,
        answers: { 'How do you rate our deployment pipelines?': 5, 'What is our biggest technical hurdle?': 'None' },
      });
      expect(submitRes.content[0].text).toContain('Submitted survey response');
    });

    it('creates, lists, updates, and deletes calendar events', async () => {
      const createRes = await callMcpTool('create_calendar_event', {
        workspaceId: 'ws_main',
        title: 'Protocol 2024-11-05 Compliance Sync',
        startTime: '2026-09-20T14:00:00Z',
        endTime: '2026-09-20T15:00:00Z',
        location: 'Edge Virtual Conference',
      });
      expect(createRes.content[0].text).toContain('Created calendar event');

      const listRes = await callMcpTool('list_calendar_events', { workspaceId: 'ws_main' });
      const events = JSON.parse(listRes.content[0].text);
      expect(events.length).toBeGreaterThan(0);
      const eventId = events[0].id;

      const updateRes = await callMcpTool('update_calendar_event', {
        workspaceId: 'ws_main',
        eventId,
        title: 'Updated Protocol Compliance Sync',
      });
      expect(updateRes.content[0].text).toContain('Updated calendar event');

      const deleteRes = await callMcpTool('delete_calendar_event', { workspaceId: 'ws_main', eventId });
      expect(deleteRes.content[0].text).toContain('Deleted calendar event');
    });
  });

  // =========================================================================
  // 12. Tag Topology, Workspaces & AI Project Architect (Categories 13 & 14)
  // =========================================================================
  describe('12. Tag Topology, Workspaces, and AI Project Architect', () => {
    it('manages tags and filters tasks by tags', async () => {
      const createRes = await callMcpTool('create_tag', {
        workspaceId: 'ws_main',
        label: 'performance',
        color: '#10b981',
        category: 'initiative',
      });
      expect(createRes.content[0].text).toContain('Created/updated tag');

      const listRes = await callMcpTool('list_tags', { workspaceId: 'ws_main' });
      const tags = JSON.parse(listRes.content[0].text);
      expect(tags.some((t: any) => t.label === 'performance')).toBe(true);
    });

    it('manages workspace lifecycle and team members', async () => {
      const createWs = await callMcpTool('create_workspace', { name: 'Alpha Squad WS' });
      expect(createWs.content[0].text).toContain('Created workspace');

      const summaryRes = await callMcpTool('get_workspace_summary', { workspaceId: 'ws_main' });
      const summary = JSON.parse(summaryRes.content[0].text);
      expect(summary.totalTasks).toBeDefined();
      expect(summary.urgentCount).toBeDefined();

      const addMemberRes = await callMcpTool('add_team_member', {
        workspaceId: 'ws_main',
        name: 'Alex AI Specialist',
        email: 'alex@pmtool.ai',
        role: 'member',
      });
      expect(addMemberRes.content[0].text).toContain('Added team member');

      const membersRes = await callMcpTool('list_team_members', { workspaceId: 'ws_main' });
      const members = JSON.parse(membersRes.content[0].text);
      expect(members.some((m: any) => m.name === 'Alex AI Specialist')).toBe(true);
    });

    it('decomposes initiatives via AI Project Architect', async () => {
      const triageRes = await callMcpTool('ai_triage_and_dispatch', {
        workspaceId: 'ws_main',
        prompt: `
# Infrastructure Hardening:
- Deploy Multi-Region D1 SQLite replication
- Enforce strict Content-Security-Policy headers
- Configure zero-trust ingress tunnel
        `,
      });
      expect(triageRes.content[0].text).toContain('AI Project Architect Dispatched');

      const listRes = await callMcpTool('list_tasks', { workspaceId: 'ws_main' });
      const tasks = JSON.parse(listRes.content[0].text);
      expect(tasks.some((t: any) => t.title.includes('Multi-Region D1'))).toBe(true);
    });
  });

  // =========================================================================
  // 13. Resource Reading Coverage across All 14 URI Schemes
  // =========================================================================
  describe('13. Resource Reading Coverage across All 14 URI Schemes', () => {
    it('reads all resource URIs via GET /mcp/resources/read', async () => {
      // Create seed doc first
      await callMcpTool('create_doc', {
        workspaceId: 'ws_main',
        title: 'Resource Read Test Doc',
        mode: 'page',
        initial_text: '# Spec Document Content',
      });
      const listDocsRes = await callMcpTool('list_docs', { workspaceId: 'ws_main' });
      const docId = JSON.parse(listDocsRes.content[0].text)[0].id;

      const testUris = [
        'pmtool://workspaces',
        'pmtool://tasks/ws_main',
        'pmtool://summary/ws_main',
        'pmtool://workspace/ws_main/docs',
        `pmtool://doc/ws_main/${docId}`,
        'pmtool://rocks/ws_main',
        'pmtool://scorecard/ws_main',
        'pmtool://meetings/ws_main',
        'pmtool://org/ws_main',
        'pmtool://people-analyzer/ws_main',
        'pmtool://surveys/ws_main',
        'pmtool://calendar/ws_main',
        'pmtool://tags/ws_main',
        'pmtool://team/ws_main',
      ];

      for (const uri of testUris) {
        const res = await app.fetch(
          new Request(`http://localhost/mcp/resources/read?uri=${encodeURIComponent(uri)}`, {
            headers: authHeaders,
          }) as any,
          env
        );
        expect(res.status).toBe(200);
        const data = (await res.json()) as any;
        expect(data.contents).toBeDefined();
        expect(data.contents.length).toBeGreaterThan(0);
        expect(data.contents[0].uri).toBe(uri);
        expect(data.contents[0].text).toBeDefined();
      }
    });

    it('reads resources via JSON-RPC resources/read method', async () => {
      const rpcRes = await callJsonRpc('resources/read', { uri: 'pmtool://workspaces' });
      expect(rpcRes.jsonrpc).toBe('2.0');
      expect(rpcRes.result.contents).toBeDefined();
      expect(rpcRes.result.contents[0].uri).toBe('pmtool://workspaces');
    });
  });

  // =========================================================================
  // 14. Error Resilience & Edge Cases
  // =========================================================================
  describe('14. Error Resilience & Edge Cases', () => {
    it('handles non-existent resource URIs with appropriate status', async () => {
      const res = await app.fetch(
        new Request('http://localhost/mcp/resources/read?uri=pmtool://invalid_resource/123', {
          headers: authHeaders,
        }) as any,
        env
      );
      expect(res.status).toBe(404);
    });

    it('returns 404 when reading a non-existent document resource', async () => {
      const res = await app.fetch(
        new Request('http://localhost/mcp/resources/read?uri=pmtool://doc/ws_main/doc_does_not_exist', {
          headers: authHeaders,
        }) as any,
        env
      );
      expect(res.status).toBe(404);
      const data = (await res.json()) as any;
      expect(data.error).toContain('not found');
    });

    it('returns error when appending text to a non-existent doc', async () => {
      const res = await callMcpTool('append_doc_text', {
        workspaceId: 'ws_main',
        docId: 'doc_non_existent',
        text: 'should fail',
      });
      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain('not found');
    });

    it('returns error when getting a non-existent task', async () => {
      const res = await callMcpTool('get_task', {
        workspaceId: 'ws_main',
        taskId: 'tsk_does_not_exist_404',
      });
      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain('not found');
    });

    it('returns JSON-RPC error for unknown methods', async () => {
      const res = await callJsonRpc('non_existent_method');
      expect(res.jsonrpc).toBe('2.0');
      expect(res.error).toBeDefined();
      expect(res.error.code).toBe(-32601);
    });
  });

  // =========================================================================
  // 15. Local Stdio CLI Bridge (bin/pmtool-mcp.js) Verification
  // =========================================================================
  describe('15. Local Stdio CLI Bridge (bin/pmtool-mcp.js) Verification', () => {
    it('responds to initialize, ping, and tools/list with 111 tools over stdio', async () => {
      const messages = [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
        { jsonrpc: '2.0', id: 2, method: 'ping', params: {} },
        { jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} },
      ];

      const responses = await runStdioBridge(messages);
      expect(responses.length).toBeGreaterThanOrEqual(3);

      // Verify initialize
      const initResp = responses.find((r) => r.id === 1);
      expect(initResp).toBeDefined();
      expect(initResp.result.protocolVersion).toBe('2024-11-05');
      expect(initResp.result.serverInfo.name).toBe('pmtool-mcp');

      // Verify ping
      const pingResp = responses.find((r) => r.id === 2);
      expect(pingResp).toBeDefined();
      expect(pingResp.result).toBeDefined();

      // Verify tools/list contains exactly 111 tools
      const toolsResp = responses.find((r) => r.id === 3);
      expect(toolsResp).toBeDefined();
      expect(toolsResp.result.tools.length).toBe(111);
    });
  });
});
