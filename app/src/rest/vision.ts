import { Hono } from 'hono';
import type { Env, UserSession } from '../types';
import { DbRepo } from '../db/repo';
import { sanitizeString } from '../utils/security';
import { buildTestVisionData } from './fixtures/vision-fixtures';

export const visionRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user: UserSession;
    repo: DbRepo;
  };
}>();

export function buildDefaultVisionData(teamId: string = 'leadership', isTest: boolean = false) {
  if (isTest) {
    return buildTestVisionData(teamId);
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
    useWithAllTeams: true,
    coreValues: [],
    coreFocus: {
      purpose: '',
      niche: ''
    },
    tenYearTarget: '',
    marketingStrategy: {
      targetMarket: '',
      uniques: [],
      provenProcess: '',
      guarantee: ''
    },
    threeYearPicture: {
      futureDate: '2029-12-31',
      revenue: { label: 'Revenue', value: '' },
      profit: { label: 'Profit', value: '' },
      measurables: [],
      whatDoesItLookLike: []
    },
    traction: {
      oneYearPlan: {
        futureDate: '2026-12-31',
        revenue: { label: 'Revenue', value: '' },
        profit: { label: 'Profit', value: '' },
        measurables: [],
        goals: []
      },
      quarterlyRocks: {
        futureDate: '2026-03-31',
        revenue: { label: 'Revenue', value: '' },
        profit: { label: 'Profit', value: '' },
        measurables: [],
        rocks: []
      },
      issuesList: []
    }
  };
}

export const DEFAULT_VISION_DATA = buildDefaultVisionData('leadership');

// Seed initial history item if history is empty
const DEFAULT_INITIAL_HISTORY = [
  {
    id: 'vhist_initial_q1',
    version_name: 'V/TO - Q1 2025',
    user_name: 'Philipp Maucher',
    created_at: '2025-03-13T17:21:00Z',
    data: JSON.stringify(DEFAULT_VISION_DATA)
  }
];

// Get current active vision
visionRouter.get('/:workspaceId/vision', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const teamId = sanitizeString(c.req.query('teamId') || 'leadership', 50);
  const repo = c.get('repo');
  const user = c.get('user');
  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const record = await repo.getWorkspaceVision(workspaceId, teamId);
  if (!record) {
    // Return default seed data for this specific team
    return c.json({
      success: true,
      data: buildDefaultVisionData(teamId, isTest),
      isDefault: true,
      updatedAt: new Date().toISOString()
    });
  }

  let parsedData = buildDefaultVisionData(teamId, isTest);
  try {
    parsedData = JSON.parse(record.data);
  } catch (e) {}

  return c.json({
    success: true,
    data: parsedData,
    updatedAt: record.updated_at,
    updatedBy: record.updated_by
  });
});

// Update / save active vision
visionRouter.put('/:workspaceId/vision', async (c) => {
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
  const visionData = body?.data || body;
  const snapshotName = body?.snapshotName ? sanitizeString(body.snapshotName, 200) : null;

  const saved = await repo.upsertWorkspaceVision(workspaceId, teamId, visionData, user?.id);

  // If user requested a named snapshot or auto-snapshot flag
  if (snapshotName) {
    await repo.createWorkspaceVisionHistory(workspaceId, teamId, snapshotName, visionData, {
      id: user?.id,
      name: user?.name || 'Vlad',
      avatar_url: user?.avatarUrl
    });
  }

  return c.json({
    success: true,
    data: typeof saved.data === 'string' ? JSON.parse(saved.data) : saved.data,
    updatedAt: saved.updated_at
  });
});

// List vision history snapshots
visionRouter.get('/:workspaceId/vision/history', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const teamId = sanitizeString(c.req.query('teamId') || 'leadership', 50);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const isTest = c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true';
  const history = await repo.getWorkspaceVisionHistory(workspaceId, teamId);
  if (!history || history.length === 0) {
    if (isTest) {
      return c.json({
        success: true,
        history: DEFAULT_INITIAL_HISTORY
      });
    }
    return c.json({
      success: true,
      history: []
    });
  }

  return c.json({
    success: true,
    history
  });
});

// Create new named snapshot in history
visionRouter.post('/:workspaceId/vision/history', async (c) => {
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
  const versionName = sanitizeString(body?.versionName || `V/TO - ${new Date().toLocaleDateString()}`, 200);
  const data = body?.data || DEFAULT_VISION_DATA;

  const item = await repo.createWorkspaceVisionHistory(workspaceId, teamId, versionName, data, {
    id: user?.id,
    name: user?.name || 'Vlad',
    avatar_url: user?.avatarUrl
  });

  return c.json({ success: true, item });
});

// Rename historical version
visionRouter.patch('/:workspaceId/vision/history/:historyId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const historyId = sanitizeString(c.req.param('historyId'), 100);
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

  const versionName = sanitizeString(body?.versionName || 'Snapshot', 200);
  const ok = await repo.updateWorkspaceVisionHistory(workspaceId, historyId, versionName);
  return c.json({ success: ok });
});

// Delete historical version
visionRouter.delete('/:workspaceId/vision/history/:historyId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const historyId = sanitizeString(c.req.param('historyId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const ok = await repo.deleteWorkspaceVisionHistory(workspaceId, historyId);
  return c.json({ success: ok });
});

// Restore historical version
visionRouter.post('/:workspaceId/vision/history/:historyId/restore', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const historyId = sanitizeString(c.req.param('historyId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const restored = await repo.restoreWorkspaceVisionHistory(workspaceId, historyId, user?.id);
  if (!restored) {
    return c.json({ error: 'Snapshot not found' }, 404);
  }

  return c.json({
    success: true,
    data: typeof restored.data === 'string' ? JSON.parse(restored.data) : restored.data,
    updatedAt: restored.updated_at
  });
});
