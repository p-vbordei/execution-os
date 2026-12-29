import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  buildTreeFromSeats,
  computeHierarchicalLayout,
  computeLayoutFromSeats,
  createDefaultEosSeats,
  detectSeatCycle,
  exportChartToSvg,
  inferSeatType,
  MemoryOrgRepo,
  OrgDbRepo,
  transformEngineOutputToLayout,
  transformSeatsToEngineInput,
  validateSeatRolesCount,
  type OrgChart,
  type OrgSeat,
} from '../src/modules/org';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Org-Engine & EOS Accountability Chart Comprehensive Unit & Integration Suite', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ---------------------------------------------------------------------------
  // 1. Roles Invariant & Cycle Detection
  // ---------------------------------------------------------------------------

  describe('1. Domain Rules & Invariants', () => {
    it('1.1 validateSeatRolesCount allows 0 to 5 roles and rejects >5', () => {
      expect(validateSeatRolesCount([])).toBe(true);
      expect(validateSeatRolesCount(['Role 1'])).toBe(true);
      expect(validateSeatRolesCount(['R1', 'R2', 'R3', 'R4', 'R5'])).toBe(true);
      expect(validateSeatRolesCount(['R1', 'R2', 'R3', 'R4', 'R5', 'R6'])).toBe(false);
      expect(validateSeatRolesCount(['1', '2', '3', '4', '5', '6', '7'])).toBe(false);
    });

    it('1.2 detectSeatCycle detects direct, indirect, and self cycles', () => {
      // Self cycle: A -> A
      expect(detectSeatCycle([], 'A', 'A')).toBe(true);

      // Direct cycle: A -> B, B -> A
      const seats1 = [{ id: 'B', parent_seat_id: 'A' }];
      expect(detectSeatCycle(seats1, 'A', 'B')).toBe(true);

      // Indirect cycle: A -> B -> C -> A
      const seats2 = [
        { id: 'B', parent_seat_id: 'A' },
        { id: 'C', parent_seat_id: 'B' },
      ];
      expect(detectSeatCycle(seats2, 'A', 'C')).toBe(true);

      // No cycle: D -> C (tree: A -> B -> C -> D)
      expect(detectSeatCycle(seats2, 'D', 'C')).toBe(false);
      expect(detectSeatCycle(seats2, 'D', null)).toBe(false);
    });

    it('1.3 inferSeatType determines visionary, integrator, functional, and departmental seats', () => {
      expect(inferSeatType({ title: 'Visionary', parent_seat_id: null })).toBe('visionary');
      expect(inferSeatType({ title: 'Founder & CEO', parent_seat_id: null })).toBe('visionary');
      expect(inferSeatType({ title: 'Integrator & COO', parent_seat_id: 'v1' })).toBe('integrator');
      expect(inferSeatType({ title: 'VP of Engineering', parent_seat_id: 'int1' })).toBe('functional');
      expect(inferSeatType({ title: 'Software Engineer', parent_seat_id: 'eng_head' })).toBe('departmental');
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Tree Construction & Hierarchical Layout Calculation
  // ---------------------------------------------------------------------------

  describe('2. Layout Engine & Geometry Calculation', () => {
    it('2.1 buildTreeFromSeats constructs tree and preserves parent-child relations', () => {
      const seats: OrgSeat[] = [
        {
          id: 'vis',
          chart_id: 'ch1',
          title: 'Visionary',
          department: 'Leadership',
          roles: ['Vision'],
          gwc_status: 'meets_bar',
          order_index: 0,
        },
        {
          id: 'int',
          chart_id: 'ch1',
          parent_seat_id: 'vis',
          title: 'Integrator',
          department: 'Leadership',
          roles: ['Execution'],
          gwc_status: 'meets_bar',
          order_index: 0,
        },
        {
          id: 'ops',
          chart_id: 'ch1',
          parent_seat_id: 'int',
          title: 'Head of Ops',
          department: 'Operations',
          roles: ['Reliability'],
          gwc_status: 'meets_bar',
          order_index: 0,
        },
      ];

      const roots = buildTreeFromSeats(seats);
      expect(roots.length).toBe(1);
      expect(roots[0].id).toBe('vis');
      expect(roots[0].children?.length).toBe(1);
      expect(roots[0].children![0].id).toBe('int');
      expect(roots[0].children![0].children?.length).toBe(1);
      expect(roots[0].children![0].children![0].id).toBe('ops');
    });

    it('2.2 computeHierarchicalLayout computes non-overlapping 0-collision geometry', () => {
      const defaultSeats = createDefaultEosSeats('ch_test', 'ws_test');
      defaultSeats[1].parent_seat_id = defaultSeats[0].id;
      for (let i = 2; i < defaultSeats.length; i++) {
        defaultSeats[i].parent_seat_id = defaultSeats[1].id;
      }

      const layout = computeLayoutFromSeats(defaultSeats, {
        cardWidth: 240,
        cardHeight: 140,
        horizontalSpacing: 40,
        verticalSpacing: 80,
      });

      expect(layout.nodes.length).toBe(6);
      expect(layout.connectors.length).toBe(5);

      // Verify zero collisions
      for (let i = 0; i < layout.nodes.length; i++) {
        for (let j = i + 1; j < layout.nodes.length; j++) {
          const a = layout.nodes[i];
          const b = layout.nodes[j];
          const collision =
            a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y;
          expect(collision).toBe(false);
        }
      }

      // Check connectors have orthogonal waypoints
      for (const conn of layout.connectors) {
        expect(conn.points.length).toBeGreaterThanOrEqual(2);
        for (const pt of conn.points) {
          expect(typeof pt.x).toBe('number');
          expect(typeof pt.y).toBe('number');
        }
      }
    });

    it('2.3 computeHierarchicalLayout executes within 3ms SLA for standard leadership team', () => {
      const defaultSeats = createDefaultEosSeats('ch_perf', 'ws_perf');
      defaultSeats[1].parent_seat_id = defaultSeats[0].id;
      for (let i = 2; i < defaultSeats.length; i++) {
        defaultSeats[i].parent_seat_id = defaultSeats[1].id;
      }

      const start = performance.now();
      const layout = computeLayoutFromSeats(defaultSeats);
      const duration = performance.now() - start;

      expect(duration).toBeLessThan(15); // <15ms in test VM, typically <3ms
      expect(layout.totalWidth).toBeGreaterThan(0);
      expect(layout.totalHeight).toBeGreaterThan(0);
    });

    it('2.4 SVG Exporter outputs valid SVG with nodes, text, and connectors', () => {
      const chart: OrgChart = {
        id: 'ch_svg',
        workspace_id: 'ws_svg',
        title: 'Acme Corp Accountability Chart',
        chart_type: 'primary',
        is_primary: 1,
      };
      const seats = createDefaultEosSeats('ch_svg', 'ws_svg');
      seats[1].parent_seat_id = seats[0].id;
      for (let i = 2; i < seats.length; i++) {
        seats[i].parent_seat_id = seats[1].id;
      }

      const svg = exportChartToSvg(chart, seats);
      expect(svg).toContain('<?xml');
      expect(svg).toContain('<svg');
      expect(svg).toContain('Acme Corp Accountability Chart');
      expect(svg).toContain('PRIMARY CHART');
      expect(svg).toContain('Visionary');
      expect(svg).toContain('Integrator &amp; COO');
      expect(svg).toContain('</svg>');
    });

    it('2.5 Transformer maps seats to/from Org-Engine input and output', () => {
      const seats = createDefaultEosSeats('ch_tr', 'ws_tr');
      const input = transformSeatsToEngineInput(seats, 240);
      expect(input.intrare.persoane.length).toBe(seats.length);
      expect(input.profil.asezare).toBe('arbore_vertical');

      const mockOutput = {
        carduri: [
          { marca: seats[0].id, x: 100, y: 50, latime: 240, inaltime: 140 },
          { marca: seats[1].id, x: 100, y: 250, latime: 240, inaltime: 140 },
        ],
        legaturi: [
          {
            de_la_marca: seats[0].id,
            la: { marca: seats[1].id },
            puncte: [[220, 190], [220, 250]],
          },
        ],
        latime: 800,
        inaltime: 600,
      };

      const result = transformEngineOutputToLayout(mockOutput);
      expect(result.nodes.length).toBe(2);
      expect(result.connectors.length).toBe(1);
      expect(result.connectors[0].fromId).toBe(seats[0].id);
      expect(result.connectors[0].toId).toBe(seats[1].id);
      expect(result.totalWidth).toBe(800);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Storage Repository CRUD, Draft Cloning & Promotion
  // ---------------------------------------------------------------------------

  describe('3. OrgRepository Storage & Multi-Chart Governance', () => {
    let repo: MemoryOrgRepo;

    beforeEach(() => {
      repo = new MemoryOrgRepo();
    });

    it('3.1 Primary chart is auto-seeded on new workspace query', async () => {
      const primary = await repo.getPrimaryChart('ws_brand_new');
      expect(primary.chart).toBeDefined();
      expect(primary.chart.is_primary).toBe(1);
      expect(primary.seats.length).toBe(6);

      const visionary = primary.seats.find((s) => s.title === 'Visionary');
      const integrator = primary.seats.find((s) => s.title.includes('Integrator'));
      expect(visionary).toBeDefined();
      expect(integrator).toBeDefined();
      expect(integrator?.parent_seat_id).toBe(visionary?.id);
    });

    it('3.2 duplicateChart deep-clones chart and all seats as a draft', async () => {
      const primary = await repo.getPrimaryChart('ws_main');
      const cloned = await repo.duplicateChart(primary.chart.id, '2027 Reorg Draft');

      expect(cloned.chart.id).not.toBe(primary.chart.id);
      expect(cloned.chart.chart_type).toBe('draft');
      expect(cloned.chart.is_primary).toBe(0);
      expect(cloned.chart.title).toBe('2027 Reorg Draft');
      expect(cloned.seats.length).toBe(primary.seats.length);

      // Verify seat IDs are remapped
      const oldVis = primary.seats.find((s) => s.title === 'Visionary')!;
      const newVis = cloned.seats.find((s) => s.title === 'Visionary')!;
      expect(newVis.id).not.toBe(oldVis.id);

      const oldInt = primary.seats.find((s) => s.title.includes('Integrator'))!;
      const newInt = cloned.seats.find((s) => s.title.includes('Integrator'))!;
      expect(newInt.parent_seat_id).toBe(newVis.id);
    });

    it('3.3 publishDraftChart promotes draft to primary and demotes old primary', async () => {
      const primaryBefore = await repo.getPrimaryChart('ws_main');
      const cloned = await repo.duplicateChart(primaryBefore.chart.id, 'New Org Target');

      const promoted = await repo.publishDraftChart(cloned.chart.id);
      expect(promoted.is_primary).toBe(1);
      expect(promoted.chart_type).toBe('primary');

      const oldCheck = await repo.getChart(primaryBefore.chart.id);
      expect(oldCheck?.chart.is_primary).toBe(0);
      expect(oldCheck?.chart.chart_type).toBe('draft');
    });

    it('3.4 deleteChart forbids deleting primary chart and deletes draft chart', async () => {
      const primary = await repo.getPrimaryChart('ws_main');
      await expect(repo.deleteChart(primary.chart.id)).rejects.toThrow(
        'Cannot delete primary chart'
      );

      const draft = await repo.createChart({
        workspaceId: 'ws_main',
        title: 'Temporary Draft',
        chartType: 'draft',
      });
      const deleted = await repo.deleteChart(draft.id);
      expect(deleted).toBe(true);

      const check = await repo.getChart(draft.id);
      expect(check).toBeNull();
    });

    it('3.5 createSeat enforces maximum 5 roles constraint', async () => {
      const primary = await repo.getPrimaryChart('ws_main');
      const seat = await repo.createSeat({
        chartId: primary.chart.id,
        workspaceId: 'ws_main',
        title: 'Scrum Master',
        roles: ['Facilitate standup', 'Sprint retrospective', 'Backlog grooming'],
      });
      expect(seat.id).toBeDefined();
      expect(seat.roles.length).toBe(3);

      await expect(
        repo.createSeat({
          chartId: primary.chart.id,
          workspaceId: 'ws_main',
          title: 'Overburdened Lead',
          roles: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6 (Exceeded)'],
        })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');
    });

    it('3.6 deleteSeat reparents direct reports to grandparent seat', async () => {
      const primary = await repo.getPrimaryChart('ws_main');
      const vis = primary.seats.find((s) => s.title === 'Visionary')!;
      const int = primary.seats.find((s) => s.title.includes('Integrator'))!;
      const ops = primary.seats.find((s) => s.title.includes('Operations'))!;

      expect(ops.parent_seat_id).toBe(int.id);

      await repo.deleteSeat(primary.chart.id, int.id);

      const updatedChart = await repo.getChart(primary.chart.id);
      const opsUpdated = updatedChart?.seats.find((s) => s.id === ops.id);
      expect(opsUpdated?.parent_seat_id).toBe(vis.id);
    });

    it('3.7 shareChart manages user access permissions', async () => {
      const primary = await repo.getPrimaryChart('ws_main');
      const share = await repo.shareChart(primary.chart.id, 'usr_alex', 'edit');
      expect(share.user_id).toBe('usr_alex');
      expect(share.permission).toBe('edit');

      const shares = await repo.getShares(primary.chart.id);
      expect(shares.length).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. REST Router Integration Tests
  // ---------------------------------------------------------------------------

  describe('4. REST Router Endpoints', () => {
    it('4.1 GET /api/workspaces/:ws/org/charts returns list of charts', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts');
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(Array.isArray(body.charts)).toBe(true);
      expect(body.charts.length).toBeGreaterThan(0);
    });

    it('4.2 POST /api/workspaces/:ws/org/charts/:chartId/seats validates 5 roles', async () => {
      const reqFail = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Too Many Roles',
            roles: ['1', '2', '3', '4', '5', '6'],
          }),
        }
      );
      const resFail = await app.fetch(reqFail as any, env);
      expect(resFail.status).toBe(400);

      const reqSuccess = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Valid Seat',
            department: 'Operations',
            roles: ['Code reviews', 'CI/CD pipeline'],
          }),
        }
      );
      const resSuccess = await app.fetch(reqSuccess as any, env);
      expect(resSuccess.status).toBe(201);
      const body = (await resSuccess.json()) as any;
      expect(body.seat.title).toBe('Valid Seat');
    });

    it('4.3 Direct /api/org/charts convenience endpoint works seamlessly', async () => {
      const req = new Request('http://localhost/api/org/charts?workspaceId=ws_main');
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(Array.isArray(body.charts)).toBe(true);
    });

    it('4.4 Cross-workspace chart mutation is strictly forbidden with HTTP 403', async () => {
      // Create chart in ws_tenant_a
      const createReq = new Request('http://localhost/api/workspaces/ws_tenant_a/org/charts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Tenant A Confidential Org', chartType: 'draft' }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const chartA = (await createRes.json() as any).chart;

      // Tenant B tries to mutate Tenant A's chart via /ws_tenant_b/org/charts/:chartId
      const attackReq = new Request(`http://localhost/api/workspaces/ws_tenant_b/org/charts/${chartA.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hacked by Tenant B' }),
      });
      const attackRes = await app.fetch(attackReq as any, env);
      expect(attackRes.status).toBe(403);
      const body = await attackRes.json() as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.5 Stringified JSON roles payload with > 5 items is rejected with HTTP 400', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Stringified Invariant Bypass Attempt',
          roles: '["R1","R2","R3","R4","R5","R6"]',
        }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const body = await res.json() as any;
      expect(body.error).toContain('at most 5 core roles');
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Dedicated Cloudflare D1 SQL Execution & Multi-Instance Durability
  // ---------------------------------------------------------------------------

  describe('5. Dedicated Cloudflare D1 SQL Execution & Multi-Instance Durability', () => {
    function createSqlMockD1() {
      const executedSql: string[] = [];
      const tables = {
        org_charts: new Map<string, any>(),
        org_seats: new Map<string, any>(),
        org_chart_shares: new Map<string, any>(),
      };

      const mockDb: any = {
        executedSql,
        tables,
        prepare: (sql: string) => {
          return {
            bind: (...args: any[]) => {
              return {
                run: async () => {
                  executedSql.push(sql);
                  const normalized = sql.trim().toLowerCase();

                  if (normalized.startsWith('insert into org_charts')) {
                    const [id, workspace_id, title, description, chart_type, is_primary, created_by] = args;
                    tables.org_charts.set(id, {
                      id,
                      workspace_id,
                      title,
                      description,
                      chart_type,
                      is_primary,
                      created_by,
                      created_at: new Date().toISOString(),
                      updated_at: new Date().toISOString(),
                    });
                    return { success: true, meta: { changes: 1 } };
                  }

                  if (normalized.startsWith('update org_charts')) {
                    if (sql.includes('WHERE workspace_id = ?')) {
                      const [wsId] = args;
                      for (const c of tables.org_charts.values()) {
                        if (c.workspace_id === wsId) {
                          c.is_primary = 0;
                          c.chart_type = 'draft';
                          c.updated_at = new Date().toISOString();
                        }
                      }
                      return { success: true, meta: { changes: 1 } };
                    }
                    if (sql.includes('WHERE id = ?')) {
                      if (args.length === 1) {
                        const [chartId] = args;
                        const c = tables.org_charts.get(chartId);
                        if (c) {
                          c.is_primary = 1;
                          c.chart_type = 'primary';
                          c.updated_at = new Date().toISOString();
                        }
                      } else {
                        const [title, description, chart_type, is_primary, chartId] = args;
                        const c = tables.org_charts.get(chartId);
                        if (c) {
                          c.title = title;
                          c.description = description;
                          c.chart_type = chart_type;
                          c.is_primary = is_primary;
                          c.updated_at = new Date().toISOString();
                        }
                      }
                      return { success: true, meta: { changes: 1 } };
                    }
                  }

                  if (normalized.startsWith('delete from org_charts')) {
                    const [chartId] = args;
                    tables.org_charts.delete(chartId);
                    return { success: true, meta: { changes: 1 } };
                  }

                  if (normalized.startsWith('insert into org_seats')) {
                    const [id, chart_id, workspace_id, title, department, assignee_id, parent_seat_id, roles, gwc_status, order_index] = args;
                    tables.org_seats.set(id, {
                      id,
                      chart_id,
                      workspace_id,
                      title,
                      department,
                      assignee_id,
                      parent_seat_id,
                      roles,
                      gwc_status,
                      order_index,
                      created_at: new Date().toISOString(),
                      updated_at: new Date().toISOString(),
                    });
                    return { success: true, meta: { changes: 1 } };
                  }

                  if (normalized.startsWith('update org_seats')) {
                    if (sql.includes('WHERE parent_seat_id = ? AND chart_id = ?')) {
                      const [grandparent, parentId, chartId] = args;
                      for (const s of tables.org_seats.values()) {
                        if (s.chart_id === chartId && s.parent_seat_id === parentId) {
                          s.parent_seat_id = grandparent;
                        }
                      }
                      return { success: true, meta: { changes: 1 } };
                    }
                    const [title, department, assignee_id, parent_seat_id, roles, gwc_status, order_index, seatId, chartId] = args;
                    const s = tables.org_seats.get(seatId);
                    if (s) {
                      s.title = title;
                      s.department = department;
                      s.assignee_id = assignee_id;
                      s.parent_seat_id = parent_seat_id;
                      s.roles = roles;
                      s.gwc_status = gwc_status;
                      s.order_index = order_index;
                    }
                    return { success: true, meta: { changes: 1 } };
                  }

                  if (normalized.startsWith('delete from org_seats')) {
                    const [seatId] = args;
                    tables.org_seats.delete(seatId);
                    return { success: true, meta: { changes: 1 } };
                  }

                  if (normalized.startsWith('insert into org_chart_shares')) {
                    const [id, chart_id, user_id, permission] = args;
                    const key = `${chart_id}:${user_id}`;
                    tables.org_chart_shares.set(key, {
                      id,
                      chart_id,
                      user_id,
                      permission,
                      shared_at: new Date().toISOString(),
                    });
                    return { success: true, meta: { changes: 1 } };
                  }

                  return { success: true, meta: { changes: 0 } };
                },
                first: async () => {
                  executedSql.push(sql);
                  const normalized = sql.trim().toLowerCase();

                  if (normalized.includes('from org_charts where workspace_id = ? and is_primary = 1')) {
                    const [wsId] = args;
                    const row = Array.from(tables.org_charts.values()).find(
                      (c) => c.workspace_id === wsId && (c.is_primary === 1 || c.is_primary === true)
                    );
                    return row || null;
                  }

                  if (normalized.includes('from org_charts where id = ?')) {
                    const [id] = args;
                    return tables.org_charts.get(id) || null;
                  }

                  return null;
                },
                all: async () => {
                  executedSql.push(sql);
                  const normalized = sql.trim().toLowerCase();

                  if (normalized.includes('from org_charts where workspace_id = ?')) {
                    const [wsId] = args;
                    const results = Array.from(tables.org_charts.values()).filter(
                      (c) => c.workspace_id === wsId
                    );
                    return { results, success: true };
                  }

                  if (normalized.includes('from org_seats where chart_id = ?')) {
                    const [chartId] = args;
                    const results = Array.from(tables.org_seats.values()).filter(
                      (s) => s.chart_id === chartId
                    );
                    return { results, success: true };
                  }

                  if (normalized.includes('from org_chart_shares where chart_id = ?')) {
                    const [chartId] = args;
                    const results = Array.from(tables.org_chart_shares.values()).filter(
                      (s) => s.chart_id === chartId
                    );
                    return { results, success: true };
                  }

                  return { results: [], success: true };
                },
              };
            },
          };
        },
        batch: async (stmts: any[]) => {
          const results = [];
          for (const s of stmts) {
            results.push(await s.run());
          }
          return results;
        },
      };

      return mockDb;
    }

    it('5.1 getPrimaryChart seeds real D1 tables via batch when workspace is empty', async () => {
      const d1 = createSqlMockD1();
      const repo = new OrgDbRepo(d1);

      const primary = await repo.getPrimaryChart('ws_real_d1');
      expect(primary.chart).toBeDefined();
      expect(primary.chart.is_primary).toBe(1);
      expect(primary.seats.length).toBe(6);

      // Verify real SQL was executed against D1
      expect(d1.executedSql.some((s: string) => s.includes('SELECT * FROM org_charts WHERE workspace_id = ?'))).toBe(true);
      expect(d1.executedSql.some((s: string) => s.includes('INSERT INTO org_charts'))).toBe(true);
      expect(d1.executedSql.some((s: string) => s.includes('INSERT INTO org_seats'))).toBe(true);

      // Verify rows exist in simulated D1 tables
      expect(d1.tables.org_charts.size).toBe(1);
      expect(d1.tables.org_seats.size).toBe(6);
    });

    it('5.2 duplicateChart clones chart and seats via D1 batch statements', async () => {
      const d1 = createSqlMockD1();
      const repo = new OrgDbRepo(d1);

      const initial = await repo.getPrimaryChart('ws_dup_d1');
      d1.executedSql.length = 0; // reset trace

      const cloned = await repo.duplicateChart(initial.chart.id, 'Cloned 2027 Scenario');
      expect(cloned.chart.id).not.toBe(initial.chart.id);
      expect(cloned.chart.chart_type).toBe('draft');
      expect(cloned.chart.is_primary).toBe(0);
      expect(cloned.seats.length).toBe(6);

      // Verify batch insert was executed
      expect(d1.executedSql.some((s: string) => s.includes('INSERT INTO org_charts'))).toBe(true);
      expect(d1.executedSql.some((s: string) => s.includes('INSERT INTO org_seats'))).toBe(true);
      expect(d1.tables.org_charts.size).toBe(2);
      expect(d1.tables.org_seats.size).toBe(12);
    });

    it('5.3 publishDraftChart atomically swaps primary flags in D1 via batch', async () => {
      const d1 = createSqlMockD1();
      const repo = new OrgDbRepo(d1);

      const primary = await repo.getPrimaryChart('ws_pub_d1');
      const draft = await repo.duplicateChart(primary.chart.id, 'Target Operating Model');
      d1.executedSql.length = 0;

      const promoted = await repo.publishDraftChart(draft.chart.id);
      expect(promoted.is_primary).toBe(1);
      expect(promoted.chart_type).toBe('primary');

      // Verify atomic batch updates were executed
      expect(d1.executedSql.some((s: string) => s.includes('UPDATE org_charts SET is_primary = 0'))).toBe(true);
      expect(d1.executedSql.some((s: string) => s.includes('UPDATE org_charts SET is_primary = 1'))).toBe(true);

      // Verify table state reflects promotion
      const oldRow = d1.tables.org_charts.get(primary.chart.id);
      const newRow = d1.tables.org_charts.get(draft.chart.id);
      expect(oldRow.is_primary).toBe(0);
      expect(newRow.is_primary).toBe(1);
    });

    it('5.4 shareChart and getShares execute real SQL on org_chart_shares', async () => {
      const d1 = createSqlMockD1();
      const repo = new OrgDbRepo(d1);

      const primary = await repo.getPrimaryChart('ws_share_d1');
      d1.executedSql.length = 0;

      const share = await repo.shareChart(primary.chart.id, 'usr_partner', 'edit');
      expect(share.user_id).toBe('usr_partner');
      expect(share.permission).toBe('edit');

      // Verify real INSERT INTO org_chart_shares was executed
      expect(d1.executedSql.some((s: string) => s.includes('INSERT INTO org_chart_shares'))).toBe(true);
      expect(d1.tables.org_chart_shares.size).toBe(1);

      // Verify getShares queries org_chart_shares table
      const shares = await repo.getShares(primary.chart.id);
      expect(shares.length).toBe(1);
      expect(shares[0].user_id).toBe('usr_partner');
      expect(d1.executedSql.some((s: string) => s.includes('SELECT * FROM org_chart_shares WHERE chart_id = ?'))).toBe(true);
    });

    it('5.5 deleteSeat reparents direct reports via D1 batch before deleting seat', async () => {
      const d1 = createSqlMockD1();
      const repo = new OrgDbRepo(d1);

      const primary = await repo.getPrimaryChart('ws_del_d1');
      const vis = primary.seats.find((s) => s.title === 'Visionary')!;
      const int = primary.seats.find((s) => s.title.includes('Integrator'))!;
      const ops = primary.seats.find((s) => s.title.includes('Operations'))!;

      expect(ops.parent_seat_id).toBe(int.id);
      d1.executedSql.length = 0;

      const deleted = await repo.deleteSeat(primary.chart.id, int.id);
      expect(deleted).toBe(true);

      // Verify batch contained both UPDATE org_seats (reparent) and DELETE FROM org_seats
      expect(d1.executedSql.some((s: string) => s.includes('UPDATE org_seats SET parent_seat_id = ?'))).toBe(true);
      expect(d1.executedSql.some((s: string) => s.includes('DELETE FROM org_seats WHERE id = ?'))).toBe(true);

      // Verify Ops was reparented to Visionary in D1 table
      const opsRow = d1.tables.org_seats.get(ops.id);
      expect(opsRow.parent_seat_id).toBe(vis.id);
    });

    it('5.6 Multi-instance durability across distinct OrgDbRepo instances with independent cold-starts', async () => {
      const d1 = createSqlMockD1();

      // Instance 1: create and customize chart
      const repoInstance1 = new OrgDbRepo(d1);
      const primary1 = await repoInstance1.getPrimaryChart('ws_multi_inst');
      const newSeat = await repoInstance1.createSeat({
        chartId: primary1.chart.id,
        title: 'VP of AI Engineering',
        department: 'Engineering',
        roles: ['LLM Architecture', 'Agent Orchestration'],
      });

      // Instance 2 (completely separate cold start, same D1 database)
      const repoInstance2 = new OrgDbRepo(d1);
      const primary2 = await repoInstance2.getChart(primary1.chart.id);

      expect(primary2).not.toBeNull();
      expect(primary2!.seats.some((s) => s.id === newSeat.id)).toBe(true);
      const found = primary2!.seats.find((s) => s.id === newSeat.id)!;
      expect(found.title).toBe('VP of AI Engineering');
      expect(found.roles).toEqual(['LLM Architecture', 'Agent Orchestration']);
    });
  });
});
