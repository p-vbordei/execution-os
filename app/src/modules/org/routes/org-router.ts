/**
 * Hono REST API Sub-Router for Org-Engine & EOS Accountability Chart
 * 
 * Mounted at:
 * - /api/workspaces (handling /:workspaceId/org/...)
 * - /api/org (handling direct /charts, /charts/:chartId, etc.)
 */

import { Hono } from 'hono';
import type { Env, UserSession } from '../../../types';
import type { DbRepo } from '../../../db/repo';
import type { OrgRepository } from '../db/repository';
import { OrgDbRepo, MemoryOrgRepo, createDefaultEosSeats } from '../db/repository';
import { computeOrgLayout } from '../engine/wasm';
import { exportChartToSvg } from '../engine/svg-exporter';
import { validateSeatRolesCount } from '../types';
import { createSeatSchema, updateSeatSchema, createChartSchema, updateChartSchema } from '../validation';

export function getOrgRepository(c: any): OrgRepository {
  const contextRepo = c.get?.('orgRepo');
  if (contextRepo) return contextRepo;

  const env = c.env as Env;
  if (env?.DB) {
    const repo = new OrgDbRepo(env.DB);
    c.set?.('orgRepo', repo);
    return repo;
  }
  return new MemoryOrgRepo();
}

function getUserId(c: any): string {
  const user = c.get('user') as UserSession | undefined;
  return (
    user?.id ||
    c.req.header('x-user-id') ||
    c.req.query('userId') ||
    'usr_founder_vollko'
  );
}

export const orgRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user?: UserSession;
    repo?: DbRepo;
    orgRepo?: OrgRepository;
  };
}>();

async function getChartInWorkspace(
  repo: OrgRepository,
  chartId: string,
  wsId?: string
): Promise<{ chartData?: { chart: any; seats: any[] }; errorStatus?: 403 | 404; errorMessage?: string }> {
  const data = await repo.getChart(chartId);
  if (!data) {
    return { errorStatus: 404, errorMessage: 'Chart not found' };
  }
  if (wsId) {
    const chartWs = data.chart.workspace_id || data.chart.workspaceId;
    if (chartWs && chartWs !== wsId) {
      return { errorStatus: 403, errorMessage: 'Chart does not belong to this workspace' };
    }
  }
  return { chartData: data };
}

// ---------------------------------------------------------------------------
// 1. Diagnostics & Health
// ---------------------------------------------------------------------------

orgRouter.get('/health', async (c) => {
  return c.json({
    ok: true,
    module: 'org-engine',
    timestamp: new Date().toISOString(),
  });
});

// ---------------------------------------------------------------------------
// 2. Charts CRUD & Promotion Endpoints (Mounted under /:workspaceId/org/...)
// ---------------------------------------------------------------------------

// List all charts for workspace
orgRouter.get('/:workspaceId/org/charts', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const repo = getOrgRepository(c);
  const charts = await repo.getCharts(wsId);
  return c.json({ charts });
});

// Create new chart / draft
const handleCreateChart = async (c: any) => {
  const wsId = c.req.param('workspaceId') || c.req.query('workspaceId') || 'ws_main';
  const repo = getOrgRepository(c);
  const userId = getUserId(c);

  let rawBody: any = {};
  try {
    rawBody = await c.req.json();
  } catch {}

  const parsed = createChartSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const data = parsed.data;

  const chart = await repo.createChart({
    workspaceId: wsId,
    title: data.title,
    description: data.description,
    chartType: data.chartType,
    isPrimary: data.isPrimary,
    createdBy: userId,
  });

  if (data.seedEos) {
    const defaultSeats = createDefaultEosSeats(chart.id, wsId);
    for (const s of defaultSeats) {
      await repo.createSeat({
        id: s.id,
        chartId: chart.id,
        workspaceId: wsId,
        title: s.title,
        department: s.department,
        assigneeId: s.assignee_id || s.assigneeId,
        assigneeName: s.assignee_name || s.assigneeName,
        assigneeAvatar: s.assignee_avatar || s.assigneeAvatar,
        parentSeatId: s.parent_seat_id || s.parentSeatId,
        roles: s.roles,
        gwcStatus: s.gwc_status || s.gwcStatus,
        orderIndex: s.order_index ?? s.orderIndex,
        isVacant: s.is_vacant ?? s.isVacant,
      });
    }
  }

  return c.json({ chart, success: true }, 201);
};

orgRouter.post('/:workspaceId/org/charts', handleCreateChart);

// Get primary chart (auto-seeds default EOS tree if none exists)
orgRouter.get('/:workspaceId/org/charts/primary', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const repo = getOrgRepository(c);
  const { chart, seats } = await repo.getPrimaryChart(wsId);
  const layout = await computeOrgLayout(seats);

  return c.json({
    chart,
    seats,
    layout,
  });
});

// Get specific chart by ID with seats and layout
orgRouter.get('/:workspaceId/org/charts/:chartId', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);
  const { chartData, errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);

  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  const layout = await computeOrgLayout(chartData!.seats);
  return c.json({
    chart: chartData!.chart,
    seats: chartData!.seats,
    layout,
  });
});

// Update chart metadata
orgRouter.put('/:workspaceId/org/charts/:chartId', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);

  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  let rawBody: any = {};
  try {
    rawBody = await c.req.json();
  } catch {}

  const parsed = updateChartSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const data = parsed.data;

  const chart = await repo.updateChart(chartId, data);

  if (!chart) {
    return c.json({ error: 'Chart not found' }, 404);
  }

  return c.json({ chart });
});

orgRouter.patch('/:workspaceId/org/charts/:chartId', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);

  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  let rawBody: any = {};
  try {
    rawBody = await c.req.json();
  } catch {}

  const parsed = updateChartSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const data = parsed.data;

  const chart = await repo.updateChart(chartId, data);

  if (!chart) {
    return c.json({ error: 'Chart not found' }, 404);
  }

  return c.json({ chart });
});

// Delete draft chart (rejects primary chart deletion with 400/403)
orgRouter.delete('/:workspaceId/org/charts/:chartId', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);

  const { chartData, errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  if (chartData!.chart.is_primary === 1 || chartData!.chart.isPrimary === 1) {
    return c.json({ error: 'Deleting the Primary Accountability Chart is strictly forbidden' }, 400);
  }

  try {
    const success = await repo.deleteChart(chartId);
    if (!success) {
      return c.json({ error: 'Chart not found' }, 404);
    }
    return c.json({ success: true, deletedChartId: chartId });
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// Duplicate / Clone chart to new draft
orgRouter.post('/:workspaceId/org/charts/:chartId/duplicate', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);
  const userId = getUserId(c);

  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}

  const newTitle = body.newChartName || body.title || body.newTitle || 'Cloned Draft Chart';

  try {
    const result = await repo.duplicateChart(chartId, newTitle, userId);
    return c.json(
      {
        chart: result.chart,
        seats: result.seats,
        message: 'Successfully cloned chart into a new draft',
      },
      201
    );
  } catch (err: any) {
    return c.json({ error: err.message }, 404);
  }
});

// Publish draft chart to primary
orgRouter.post('/:workspaceId/org/charts/:chartId/publish', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);

  const { chartData, errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  if (chartData!.chart.is_primary === 1 || chartData!.chart.isPrimary === 1) {
    return c.json({ chart: chartData!.chart, message: 'Chart is already Primary' }, 200);
  }

  try {
    const updated = await repo.publishDraftChart(chartId);
    return c.json({
      chart: updated,
      message: 'Draft promoted to Primary Accountability Chart successfully',
    });
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// ---------------------------------------------------------------------------
// 3. Seats Management Endpoints
// ---------------------------------------------------------------------------

// Create seat under chart
orgRouter.post('/:workspaceId/org/charts/:chartId/seats', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);

  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}

  const parsed = createSeatSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Validation error' },
      400
    );
  }

  try {
    const seat = await repo.createSeat({
      ...parsed.data,
      chartId,
      workspaceId: wsId,
    });

    return c.json({ seat }, 201);
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// Update seat
orgRouter.patch('/:workspaceId/org/charts/:chartId/seats/:seatId', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const seatId = c.req.param('seatId');
  const repo = getOrgRepository(c);

  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}

  const parsed = updateSeatSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Validation error' },
      400
    );
  }

  try {
    const updated = await repo.updateSeat(chartId, seatId, parsed.data);

    if (!updated) {
      return c.json({ error: 'Seat not found' }, 404);
    }

    return c.json({ seat: updated });
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// Delete seat
orgRouter.delete('/:workspaceId/org/charts/:chartId/seats/:seatId', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const seatId = c.req.param('seatId');
  const repo = getOrgRepository(c);

  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);
  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  const success = await repo.deleteSeat(chartId, seatId);
  if (!success) {
    return c.json({ error: 'Seat not found' }, 404);
  }

  return c.json({ success: true, deletedSeatId: seatId });
});

// ---------------------------------------------------------------------------
// 4. Layout Computation & SVG Export
// ---------------------------------------------------------------------------

// Recompute layout geometry
orgRouter.post('/:workspaceId/org/charts/:chartId/layout', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);
  const { chartData, errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);

  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  const layout = await computeOrgLayout(chartData!.seats);
  return c.json(layout);
});

// Export standalone SVG diagram
orgRouter.get('/:workspaceId/org/charts/:chartId/export/svg', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);
  const { chartData, errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);

  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  const svg = exportChartToSvg(chartData!.chart, chartData!.seats);
  return new Response(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': `inline; filename="accountability-chart-${chartId}.svg"`,
    },
  });
});

// ---------------------------------------------------------------------------
// 5. Chart Sharing Endpoints
// ---------------------------------------------------------------------------

orgRouter.get('/:workspaceId/org/charts/:chartId/shares', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);
  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);

  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  const shares = await repo.getShares(chartId);
  return c.json({ shares });
});

orgRouter.post('/:workspaceId/org/charts/:chartId/shares', async (c) => {
  const wsId = c.req.param('workspaceId') || 'ws_main';
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);
  const { errorStatus, errorMessage } = await getChartInWorkspace(repo, chartId, wsId);

  if (errorStatus && errorMessage) {
    return c.json({ error: errorMessage }, errorStatus);
  }

  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}

  const userId = body.userId || body.user_id;
  const permission = body.permission || 'view';

  if (!userId) {
    return c.json({ error: 'Missing userId for share' }, 400);
  }

  const share = await repo.shareChart(chartId, userId, permission);
  return c.json({ share }, 201);
});

// ---------------------------------------------------------------------------
// 6. Direct /api/org convenience routes (mapping to ws_main or active workspace)
// ---------------------------------------------------------------------------

orgRouter.get('/charts', async (c) => {
  const wsId = c.req.query('workspaceId') || 'ws_main';
  const repo = getOrgRepository(c);
  const charts = await repo.getCharts(wsId);
  return c.json({ charts });
});

orgRouter.post('/charts', handleCreateChart);

orgRouter.get('/charts/primary', async (c) => {
  const wsId = c.req.query('workspaceId') || 'ws_main';
  const repo = getOrgRepository(c);
  const { chart, seats } = await repo.getPrimaryChart(wsId);
  const layout = await computeOrgLayout(seats);
  return c.json({ chart, seats, layout });
});

orgRouter.get('/charts/:chartId', async (c) => {
  const chartId = c.req.param('chartId');
  const repo = getOrgRepository(c);
  const data = await repo.getChart(chartId);
  if (!data) return c.json({ error: 'Chart not found' }, 404);
  const layout = await computeOrgLayout(data.seats);
  return c.json({ chart: data.chart, seats: data.seats, layout });
});
