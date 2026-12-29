import { Hono } from 'hono';
import type { Env, UserSession } from '../types';
import { DbRepo } from '../db/repo';
import { sanitizeString } from '../utils/security';
import { DEFAULT_VISION_DATA } from './vision';
import { buildTestRocksData } from './fixtures/rocks-fixtures';
import {
  createRockSchema,
  updateRockSchema,
  rockMilestoneInputSchema,
  rockCommentInputSchema,
  dropToIssuesSchema,
  rocksImportSchema,
} from './validation';

export const rocksRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user: UserSession;
    repo: DbRepo;
  };
}>();

export interface RockMilestone {
  id: string;
  title: string;
  status: 'pending' | 'completed';
  dueDate?: string;
  assigneeName?: string;
  assigneeAvatar?: string;
}

export interface RockComment {
  id: string;
  userName: string;
  userAvatar?: string;
  text: string;
  createdAt: string;
}

export interface RockItem {
  id: string;
  title: string;
  description?: string;
  type: 'company' | 'individual';
  status: 'on_track' | 'off_track' | 'complete';
  ownerName: string;
  ownerAvatar?: string;
  team: string;
  teamBadge?: string;
  dueDate: string;
  quarter: string;
  milestones: RockMilestone[];
  comments?: RockComment[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceRocksData {
  teamId: string;
  teamName: string;
  teamBadge: string;
  currentQuarter: string;
  availableQuarters: string[];
  rocks: RockItem[];
}

export function buildDefaultRocksData(teamId: string = 'leadership', isTest: boolean = false): WorkspaceRocksData {
  if (isTest) {
    return buildTestRocksData(teamId);
  }
  const normTeam = (teamId || 'leadership').toLowerCase();
  const teamMap: Record<string, { name: string; badge: string }> = {
    leadership: { name: 'Leadership Team', badge: 'LT' },
    engineering: { name: 'Engineering & Product', badge: 'ENG' },
    sales: { name: 'Sales & Revenue', badge: 'SALES' },
    marketing: { name: 'Growth Marketing', badge: 'MKT' },
    operations: { name: 'Operations & People', badge: 'OPS' },
    finance: { name: 'Finance & Compliance', badge: 'FIN' },
  };
  const team = teamMap[normTeam] || { name: `${teamId.charAt(0).toUpperCase() + teamId.slice(1)} Team`, badge: teamId.slice(0, 3).toUpperCase() };
  return {
    teamId: normTeam,
    teamName: team.name,
    teamBadge: team.badge,
    currentQuarter: 'Q1 2026',
    availableQuarters: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
    rocks: []
  };
}

export const DEFAULT_ROCKS_DATA: WorkspaceRocksData = buildDefaultRocksData('leadership');

// 1. GET /:workspaceId/rocks
rocksRouter.get('/:workspaceId/rocks', async (c) => {
  const repo = c.get('repo');
  const workspaceId = c.req.param('workspaceId');
  const teamId = c.req.query('teamId') || 'leadership';
  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';
  const fallback = buildDefaultRocksData(teamId, isTest);

  const record = await repo.getWorkspaceRocks(workspaceId, teamId);
  if (!record) {
    if (isTest) {
      // Seed initial rocks for requested team in test mode
      const seeded = await repo.upsertWorkspaceRocks(
        workspaceId,
        teamId,
        fallback,
        c.get('user')?.id
      );
      const data: WorkspaceRocksData = JSON.parse(seeded.data);
      return c.json({ success: true, data, source: 'seed' });
    }
    return c.json({ success: true, data: fallback });
  }

  try {
    const data: WorkspaceRocksData = JSON.parse(record.data);
    return c.json({ success: true, data, updated_at: record.updated_at });
  } catch (e) {
    return c.json({ success: true, data: fallback, error: 'Failed to parse rocks data, fallback to seed' });
  }
});

// 2. PUT /:workspaceId/rocks
rocksRouter.put('/:workspaceId/rocks', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const teamId = body?.teamId || 'leadership';
  const data = body?.data || body;

  const updated = await repo.upsertWorkspaceRocks(workspaceId, teamId, data, user?.id);
  const parsed: WorkspaceRocksData = JSON.parse(updated.data);

  return c.json({ success: true, data: parsed, updated_at: updated.updated_at });
});

// 3. POST /:workspaceId/rocks/items (Create Rock)
rocksRouter.post('/:workspaceId/rocks/items', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = createRockSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  const teamId = body.teamId || 'leadership';
  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  let rocksData: WorkspaceRocksData = currentRecord ? JSON.parse(currentRecord.data) : buildDefaultRocksData(teamId);

  const title = body.title;
  const description = body.description;
  const type: 'company' | 'individual' = body.type;
  const status: 'on_track' | 'off_track' | 'complete' = body.status;
  const ownerName = sanitizeString(body.ownerName || user?.name || 'Vlad');
  const ownerAvatar = body.ownerAvatar || user?.avatarUrl || '';
  const team = body.team;
  const teamBadge = body.teamBadge;
  const dueDate = body.dueDate;
  const quarter = body.quarter || rocksData.currentQuarter || 'Q1 2026';

  const newMilestones: RockMilestone[] = (body.milestones || []).map((m: any, idx: number) => ({
    id: m.id || `ms_${Date.now()}_${idx}`,
    title: sanitizeString(m.title || `Milestone ${idx + 1}`),
    status: m.status === 'completed' ? 'completed' : 'pending',
    dueDate: m.dueDate,
    assigneeName: m.assigneeName,
    assigneeAvatar: m.assigneeAvatar
  }));

  const newRock: RockItem = {
    id: `rock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    description,
    type,
    status,
    ownerName,
    ownerAvatar,
    team,
    teamBadge,
    dueDate,
    quarter: quarter as string,
    milestones: newMilestones,
    comments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  rocksData.rocks.push(newRock);

  await repo.upsertWorkspaceRocks(workspaceId, teamId, rocksData, user?.id);
  return c.json({ success: true, data: newRock });
});

// 4. PATCH /:workspaceId/rocks/items/:rockId (Update Rock)
rocksRouter.patch('/:workspaceId/rocks/items/:rockId', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = updateRockSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;
  const teamId = body.teamId || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  let rocksData: WorkspaceRocksData = currentRecord ? JSON.parse(currentRecord.data) : buildDefaultRocksData(teamId);

  const idx = rocksData.rocks.findIndex(r => r.id === rockId);
  if (idx === -1) {
    return c.json({ error: 'Rock not found' }, 404);
  }

  const rock = rocksData.rocks[idx];
  if (body.title !== undefined) rock.title = body.title;
  if (body.description !== undefined) rock.description = body.description;
  if (body.type !== undefined) rock.type = body.type;
  if (body.status !== undefined) rock.status = body.status;
  if (body.ownerName !== undefined) rock.ownerName = body.ownerName;
  if (body.ownerAvatar !== undefined) rock.ownerAvatar = body.ownerAvatar;
  if (body.team !== undefined) rock.team = body.team;
  if (body.teamBadge !== undefined) rock.teamBadge = body.teamBadge;
  if (body.dueDate !== undefined) rock.dueDate = body.dueDate;
  if (body.quarter !== undefined) rock.quarter = body.quarter as string;
  if (body.milestones !== undefined && Array.isArray(body.milestones)) {
    rock.milestones = body.milestones;
  }
  rock.updatedAt = new Date().toISOString();

  await repo.upsertWorkspaceRocks(workspaceId, teamId, rocksData, user?.id);
  return c.json({ success: true, data: rock });
});

// 5. DELETE /:workspaceId/rocks/items/:rockId (Delete Rock)
rocksRouter.delete('/:workspaceId/rocks/items/:rockId', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  const teamId = c.req.query('teamId') || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  if (!currentRecord) {
    return c.json({ error: 'Rock not found' }, 404);
  }

  let rocksData: WorkspaceRocksData = JSON.parse(currentRecord.data);
  const initialLen = rocksData.rocks.length;
  rocksData.rocks = rocksData.rocks.filter(r => r.id !== rockId);

  if (rocksData.rocks.length === initialLen) {
    return c.json({ error: 'Rock not found' }, 404);
  }

  await repo.upsertWorkspaceRocks(workspaceId, teamId, rocksData, user?.id);
  return c.json({ success: true, message: 'Rock removed successfully' });
});

// 6. POST /:workspaceId/rocks/items/:rockId/milestones
rocksRouter.post('/:workspaceId/rocks/items/:rockId/milestones', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = rockMilestoneInputSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;
  const teamId = (safeBody as any).teamId || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  let rocksData: WorkspaceRocksData = currentRecord ? JSON.parse(currentRecord.data) : buildDefaultRocksData(teamId);

  const rock = rocksData.rocks.find(r => r.id === rockId);
  if (!rock) return c.json({ error: 'Rock not found' }, 404);

  const newMilestone: RockMilestone = {
    id: body.id || `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: body.title || 'New Milestone',
    status: body.status,
    dueDate: body.dueDate || rock.dueDate,
    assigneeName: body.assigneeName || rock.ownerName,
    assigneeAvatar: body.assigneeAvatar || rock.ownerAvatar
  };

  rock.milestones = rock.milestones || [];
  rock.milestones.push(newMilestone);
  rock.updatedAt = new Date().toISOString();

  await repo.upsertWorkspaceRocks(workspaceId, teamId, rocksData, user?.id);
  return c.json({ success: true, data: newMilestone, rock });
});

// 7. PATCH /:workspaceId/rocks/items/:rockId/milestones/:milestoneId
rocksRouter.patch('/:workspaceId/rocks/items/:rockId/milestones/:milestoneId', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  const milestoneId = c.req.param('milestoneId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = rockMilestoneInputSchema.partial().safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;
  const teamId = (safeBody as any).teamId || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  let rocksData: WorkspaceRocksData = currentRecord ? JSON.parse(currentRecord.data) : buildDefaultRocksData(teamId);

  const rock = rocksData.rocks.find(r => r.id === rockId);
  if (!rock) return c.json({ error: 'Rock not found' }, 404);

  const ms = rock.milestones?.find(m => m.id === milestoneId);
  if (!ms) return c.json({ error: 'Milestone not found' }, 404);

  if (body.title !== undefined) ms.title = body.title;
  if (body.status !== undefined) ms.status = body.status;
  if (body.dueDate !== undefined) ms.dueDate = body.dueDate;
  if (body.assigneeName !== undefined) ms.assigneeName = body.assigneeName;
  if (body.assigneeAvatar !== undefined) ms.assigneeAvatar = body.assigneeAvatar;

  rock.updatedAt = new Date().toISOString();

  await repo.upsertWorkspaceRocks(workspaceId, teamId, rocksData, user?.id);
  return c.json({ success: true, data: ms, rock });
});

// 8. DELETE /:workspaceId/rocks/items/:rockId/milestones/:milestoneId
rocksRouter.delete('/:workspaceId/rocks/items/:rockId/milestones/:milestoneId', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  const milestoneId = c.req.param('milestoneId');
  const teamId = c.req.query('teamId') || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  if (!currentRecord) return c.json({ error: 'Rock not found' }, 404);

  let rocksData: WorkspaceRocksData = JSON.parse(currentRecord.data);
  const rock = rocksData.rocks.find(r => r.id === rockId);
  if (!rock) return c.json({ error: 'Rock not found' }, 404);

  rock.milestones = (rock.milestones || []).filter(m => m.id !== milestoneId);
  rock.updatedAt = new Date().toISOString();

  await repo.upsertWorkspaceRocks(workspaceId, teamId, rocksData, user?.id);
  return c.json({ success: true, message: 'Milestone deleted', rock });
});

// 9. POST /:workspaceId/rocks/items/:rockId/comments
rocksRouter.post('/:workspaceId/rocks/items/:rockId/comments', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = rockCommentInputSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Comment text required' }, 400);
  }
  const body = parsed.data;
  const teamId = body.teamId || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  let rocksData: WorkspaceRocksData = currentRecord ? JSON.parse(currentRecord.data) : buildDefaultRocksData(teamId);

  const rock = rocksData.rocks.find(r => r.id === rockId);
  if (!rock) return c.json({ error: 'Rock not found' }, 404);

  const text = sanitizeString(body.text);

  const newComment: RockComment = {
    id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userName: user?.name || body.userName || 'Vlad',
    userAvatar: user?.avatarUrl || body.userAvatar || '',
    text,
    createdAt: new Date().toISOString()
  };

  rock.comments = rock.comments || [];
  rock.comments.push(newComment);
  rock.updatedAt = new Date().toISOString();

  await repo.upsertWorkspaceRocks(workspaceId, teamId, rocksData, user?.id);
  return c.json({ success: true, data: newComment, rock });
});

// 10. POST /:workspaceId/rocks/items/:rockId/drop-to-issues (Raise Issue matching rocks_tools.png)
rocksRouter.post('/:workspaceId/rocks/items/:rockId/drop-to-issues', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = dropToIssuesSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;
  const teamId = body.teamId || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  let rocksData: WorkspaceRocksData = currentRecord ? JSON.parse(currentRecord.data) : buildDefaultRocksData(teamId);

  const rock = rocksData.rocks.find(r => r.id === rockId);
  if (!rock) return c.json({ error: 'Rock not found' }, 404);

  const termType = body.termType === 'long_term' ? 'long_term' : 'short_term';
  const issueTitle = sanitizeString(body.title || `Rock '${rock.title}' is off-track`);
  const issueDesc = sanitizeString(body.description || rock.description || `Originating from quarterly rock: ${rock.title}`);
  const priority = body.priority || 'high';

  // 1. Create a D1 task
  const taskId = `tsk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await repo.upsertTask({
      id: taskId,
      workspace_id: workspaceId,
      title: issueTitle,
      description: issueDesc,
      status: 'todo',
      priority: priority,
      swimlane: 'Issues',
      assignee_id: user?.id || 'usr_founder_vollko',
      due_date: rock.dueDate,
      tags: JSON.stringify(['issue', termType === 'long_term' ? 'long-term' : 'short-term', 'eos-rock']),
      position: 0,
    });
  } catch (e) {
    // If table/method structure differs slightly, continue
  }

  // 2. Also append to V/TO Issues list
  try {
    const vto = await repo.getWorkspaceVision(workspaceId, teamId);
    let vtoData = vto ? JSON.parse(vto.data) : JSON.parse(JSON.stringify(DEFAULT_VISION_DATA));
    if (vtoData.traction && Array.isArray(vtoData.traction.issuesList)) {
      vtoData.traction.issuesList.push({
        id: `iss_${Date.now()}`,
        text: issueTitle,
        issue: issueTitle,
        owner: rock.ownerName,
        priority: priority === 'high' ? 1 : 2,
        status: 'open',
        type: termType
      });
      await repo.upsertWorkspaceVision(workspaceId, teamId, vtoData, user?.id);
    }
  } catch (e) {}

  return c.json({
    success: true,
    message: `Issue raised from rock: ${rock.title}`,
    issue: {
      id: taskId,
      title: issueTitle,
      description: issueDesc,
      priority,
      termType,
      owner: rock.ownerName,
      team: rock.team
    }
  });
});

// 11. POST /:workspaceId/rocks/items/:rockId/convert-to-task (Mirror Rock into PMTool Task ecosystem)
rocksRouter.post('/:workspaceId/rocks/items/:rockId/convert-to-task', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const rockId = c.req.param('rockId');
  const body = await c.req.json().catch(() => ({}));
  const teamId = body.teamId || 'leadership';

  const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
  let rocksData: WorkspaceRocksData = currentRecord ? JSON.parse(currentRecord.data) : buildDefaultRocksData(teamId);

  const rock = rocksData.rocks.find(r => r.id === rockId);
  if (!rock) return c.json({ error: 'Rock not found' }, 404);

  const taskId = `tsk_rock_${rock.id}`;
  const statusMap: Record<string, 'todo' | 'in_progress' | 'done'> = {
    complete: 'done',
    on_track: 'in_progress',
    off_track: 'todo'
  };
  const priorityMap: Record<string, 'low' | 'medium' | 'high' | 'urgent'> = {
    complete: 'low',
    on_track: 'medium',
    off_track: 'urgent'
  };

  const subtasks = (rock.milestones || []).map(m => ({
    id: m.id,
    title: m.title,
    done: m.status === 'completed',
    due_date: m.dueDate
  }));

  const taskPayload = {
    id: taskId,
    workspace_id: workspaceId,
    title: `[Rock] ${rock.title}`,
    description: rock.description || `Quarterly priority owned by ${rock.ownerName} (${rock.team})`,
    status: statusMap[rock.status] || 'in_progress',
    priority: priorityMap[rock.status] || 'medium',
    assignee_id: user?.id || 'usr_founder_vollko',
    assignee_name: rock.ownerName,
    due_date: rock.dueDate,
    swimlane: 'Quarterly Rocks',
    tags: JSON.stringify(['eos-rock', rock.type === 'company' ? 'company-rock' : 'individual-rock', rock.quarter || 'Q1 2026']),
    subtasks: JSON.stringify(subtasks),
    position: 0
  };

  try {
    await repo.upsertTask(taskPayload as any);
  } catch (err: any) {
    return c.json({ error: 'Failed to create task in repository', details: err?.message }, 500);
  }

  return c.json({
    success: true,
    message: `Rock converted into PMTool Task #${taskId}`,
    task: taskPayload
  });
});

// 12. GET /:workspaceId/rocks/export (Export Rocks JSON)
rocksRouter.get('/:workspaceId/rocks/export', async (c) => {
  const repo = c.get('repo');
  const workspaceId = c.req.param('workspaceId');
  const teamId = c.req.query('teamId') || 'leadership';

  const record = await repo.getWorkspaceRocks(workspaceId, teamId);
  const data: WorkspaceRocksData = record ? JSON.parse(record.data) : buildDefaultRocksData(teamId);

  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="rocks-${teamId}-${data.currentQuarter.replace(/\s+/g, '_')}.json"`
    }
  });
});

// 13. POST /:workspaceId/rocks/import (Import Rocks JSON)
rocksRouter.post('/:workspaceId/rocks/import', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = rocksImportSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid rocks import payload. Expected { rocks: [...] }' }, 400);
  }
  const body = parsed.data;
  const teamId = body.teamId || 'leadership';

  const updated = await repo.upsertWorkspaceRocks(workspaceId, teamId, safeBody, user?.id);
  const parsedData: WorkspaceRocksData = JSON.parse(updated.data);

  return c.json({ success: true, message: `Imported ${parsedData.rocks.length} rocks successfully`, data: parsedData });
});

