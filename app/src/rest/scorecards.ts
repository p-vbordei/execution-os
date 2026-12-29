import { Hono } from 'hono';
import type { Env, UserSession } from '../types';
import { DbRepo } from '../db/repo';
import { sanitizeString } from '../utils/security';
import { buildTestScorecardData } from './fixtures/scorecards-fixtures';
import {
  createScorecardMeasurableSchema,
  updateScorecardMeasurableSchema,
  scorecardEntrySchema,
  scorecardImportCsvSchema,
} from './validation';

export const scorecardRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user: UserSession;
    repo: DbRepo;
  };
}>();

export const DEFAULT_WEEKS = [
  { id: 'w_13', label: 'Jan 26 – 01', date: '2026-01-26' },
  { id: 'w_12', label: 'Jan 19 – 25', date: '2026-01-19' },
  { id: 'w_11', label: 'Jan 12 – 18', date: '2026-01-12' },
  { id: 'w_10', label: 'Jan 05 – 11', date: '2026-01-05' },
  { id: 'w_9', label: '2025 Dec 29 – 04', date: '2025-12-29' },
  { id: 'w_8', label: '2025 Dec 22 – 28', date: '2025-12-22' },
  { id: 'w_7', label: '2025 Dec 15 – 21', date: '2025-12-15' },
  { id: 'w_6', label: '2025 Dec 08 – 14', date: '2025-12-08' },
  { id: 'w_5', label: '2025 Dec 01 – 07', date: '2025-12-01' },
  { id: 'w_4', label: '2025 Nov 24 – 30', date: '2025-11-24' },
  { id: 'w_3', label: '2025 Nov 17 – 23', date: '2025-11-17' },
  { id: 'w_2', label: '2025 Nov 10 – 16', date: '2025-11-10' },
  { id: 'w_1', label: '2025 Nov 03 – 09', date: '2025-11-03' }
];

export interface ScorecardMeasurable {
  id: string;
  title: string;
  description?: string;
  type: string;
  unit?: string;
  operator: string;
  target: number | string;
  cadence: string;
  team: string;
  teamBadge?: string;
  owner: {
    id: string;
    name: string;
    avatar?: string;
  };
  color: string;
  activeInChart: boolean;
  entries: Record<string, any>;
}

export interface ScorecardData {
  teamId: string;
  teamName: string;
  teamBadge: string;
  cadence: string;
  timeframe: string;
  showChart: boolean;
  showAverage: boolean;
  showTotal: boolean;
  weeks: Array<{ id: string; label: string; date: string }>;
  measurables: ScorecardMeasurable[];
}

export function buildDefaultScorecardData(teamId: string = 'leadership', isTest: boolean = false): ScorecardData {
  if (isTest) {
    return buildTestScorecardData(teamId);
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
    cadence: 'weekly',
    timeframe: '13_weeks',
    showChart: true,
    showAverage: true,
    showTotal: true,
    weeks: DEFAULT_WEEKS,
    measurables: []
  };
}

export const DEFAULT_SCORECARD_DATA: ScorecardData = buildDefaultScorecardData('leadership');

// 1. GET Scorecard
scorecardRouter.get('/:workspaceId/scorecards', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const teamId = sanitizeString(c.req.query('teamId') || 'leadership', 50);
  const repo = c.get('repo');
  const user = c.get('user');
  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const record = await repo.getWorkspaceScorecard(workspaceId, teamId);
  if (!record) {
    return c.json({
      success: true,
      data: buildDefaultScorecardData(teamId, isTest),
      isDefault: true,
      updatedAt: new Date().toISOString()
    });
  }

  let parsedData = buildDefaultScorecardData(teamId, isTest);
  try {
    parsedData = JSON.parse(record.data);
  } catch (e) {
    console.error('Failed to parse scorecard record data:', e);
  }

  return c.json({
    success: true,
    data: parsedData,
    updatedAt: record.updated_at,
    updatedBy: record.updated_by
  });
});

// 2. PUT / Save active scorecard
scorecardRouter.put('/:workspaceId/scorecards', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const teamId = sanitizeString(body?.teamId || 'leadership', 50);
  const scorecardData = body?.data || body;

  const saved = await repo.upsertWorkspaceScorecard(workspaceId, teamId, scorecardData, user?.id);

  return c.json({
    success: true,
    data: typeof saved.data === 'string' ? JSON.parse(saved.data) : saved.data,
    updatedAt: saved.updated_at
  });
});

// 3. POST / Add new measurable
scorecardRouter.post('/:workspaceId/scorecards/measurables', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const parsed = createScorecardMeasurableSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const validatedBody = parsed.data;

  const teamId = sanitizeString(validatedBody.teamId || 'leadership', 50);
  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';
  const record = await repo.getWorkspaceScorecard(workspaceId, teamId);
  const scorecard: ScorecardData = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId, isTest);

  const newId = `ms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const palette = ['#f97316', '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4', '#10b981', '#eab308'];
  const color = validatedBody.color || palette[scorecard.measurables.length % palette.length];

  const newMeasurable: ScorecardMeasurable = {
    id: newId,
    title: validatedBody.title,
    description: validatedBody.description,
    type: validatedBody.type,
    unit: validatedBody.unit || (validatedBody.type === 'percentage' ? '%' : validatedBody.type === 'currency' ? '$' : 'N'),
    operator: validatedBody.operator,
    target: validatedBody.target,
    cadence: validatedBody.cadence,
    team: validatedBody.team,
    teamBadge: validatedBody.teamBadge,
    owner: {
      id: validatedBody.owner?.id || user?.id || 'usr_founder_demo',
      name: validatedBody.owner?.name || user?.name || 'Vlad',
      avatar: validatedBody.owner?.avatar || user?.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=64&h=64&fit=crop&crop=faces'
    },
    color,
    activeInChart: true,
    entries: validatedBody.entries || {}
  };

  scorecard.measurables.push(newMeasurable);

  await repo.upsertWorkspaceScorecard(workspaceId, teamId, scorecard, user?.id);

  return c.json({
    success: true,
    measurable: newMeasurable,
    scorecard
  });
});

// 4. PATCH / Update measurable
scorecardRouter.patch('/:workspaceId/scorecards/measurables/:measurableId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const measurableId = sanitizeString(c.req.param('measurableId'), 100);
  const teamId = sanitizeString(c.req.query('teamId') || 'leadership', 50);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const parsed = updateScorecardMeasurableSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }

  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';
  const record = await repo.getWorkspaceScorecard(workspaceId, teamId);
  const scorecard: ScorecardData = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId, isTest);

  const itemIndex = scorecard.measurables.findIndex((m: any) => m.id === measurableId);
  if (itemIndex === -1) {
    return c.json({ error: 'Measurable not found' }, 404);
  }

  const existing = scorecard.measurables[itemIndex];
  scorecard.measurables[itemIndex] = {
    ...existing,
    ...parsed.data,
    id: existing.id, // protect ID from alteration
    owner: parsed.data.owner
      ? {
          ...existing.owner,
          ...parsed.data.owner,
          id: parsed.data.owner.id || existing.owner.id,
        }
      : existing.owner,
  } as ScorecardMeasurable;

  await repo.upsertWorkspaceScorecard(workspaceId, teamId, scorecard, user?.id);

  return c.json({
    success: true,
    measurable: scorecard.measurables[itemIndex],
    scorecard
  });
});

// 5. DELETE / Remove measurable
scorecardRouter.delete('/:workspaceId/scorecards/measurables/:measurableId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const measurableId = sanitizeString(c.req.param('measurableId'), 100);
  const teamId = sanitizeString(c.req.query('teamId') || 'leadership', 50);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';
  const record = await repo.getWorkspaceScorecard(workspaceId, teamId);
  const scorecard: ScorecardData = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId, isTest);

  scorecard.measurables = scorecard.measurables.filter((m: any) => m.id !== measurableId);

  await repo.upsertWorkspaceScorecard(workspaceId, teamId, scorecard, user?.id);

  return c.json({
    success: true,
    deletedId: measurableId,
    scorecard
  });
});

// 6. POST / Update entry cell (quick inline cell autosave)
scorecardRouter.post('/:workspaceId/scorecards/entries', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const teamId = sanitizeString(c.req.query('teamId') || 'leadership', 50);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const parsed = scorecardEntrySchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: 'measurableId and dateKey are required' }, 400);
  }

  const { measurableId, dateKey, value } = parsed.data;

  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';
  const record = await repo.getWorkspaceScorecard(workspaceId, teamId);
  const scorecard: ScorecardData = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId, isTest);

  const item = scorecard.measurables.find((m: any) => m.id === measurableId);
  if (!item) {
    return c.json({ error: 'Measurable not found' }, 404);
  }

  if (!item.entries) {
    item.entries = {};
  }
  item.entries[dateKey] = value;

  await repo.upsertWorkspaceScorecard(workspaceId, teamId, scorecard, user?.id);

  return c.json({
    success: true,
    measurableId,
    dateKey,
    value,
    scorecard
  });
});

// 7. POST / Import CSV measurables & data
scorecardRouter.post('/:workspaceId/scorecards/import-csv', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const parsed = scorecardImportCsvSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: 'No rows provided for CSV import' }, 400);
  }

  const teamId = sanitizeString(parsed.data.teamId || 'leadership', 50);
  const rows = parsed.data.rows;

  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';
  const record = await repo.getWorkspaceScorecard(workspaceId, teamId);
  const scorecard: ScorecardData = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId, isTest);

  const palette = ['#f97316', '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4', '#10b981', '#eab308'];
  let importedCount = 0;

  for (const row of rows) {
    if (!row || typeof row !== 'object' || !row.title) continue;
    const newId = `ms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const color = palette[scorecard.measurables.length % palette.length];

    const measurable: ScorecardMeasurable = {
      id: newId,
      title: sanitizeString(row.title, 120),
      description: sanitizeString(row.description || '', 300),
      type: row.type || 'number',
      unit: row.unit || (row.type === 'percentage' ? '%' : row.type === 'currency' ? '$' : 'N'),
      operator: row.operator || '>=',
      target: row.target ?? 100,
      cadence: row.cadence || 'weekly',
      team: row.team || 'Leadership Team',
      teamBadge: row.teamBadge || 'LT',
      owner: {
        id: row.owner?.id || user?.id || 'usr_founder_demo',
        name: row.owner?.name || user?.name || 'Vlad',
        avatar: row.owner?.avatar || user?.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=64&h=64&fit=crop&crop=faces'
      },
      color,
      activeInChart: true,
      entries: row.entries || {}
    };

    scorecard.measurables.push(measurable);
    importedCount++;
  }

  await repo.upsertWorkspaceScorecard(workspaceId, teamId, scorecard, user?.id);

  return c.json({
    success: true,
    importedCount,
    scorecard
  });
});
