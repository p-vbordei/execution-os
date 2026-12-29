import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  computeLayoutFromSeats,
  createDefaultEosSeats,
  detectSeatCycle,
  exportChartToSvg,
  MemoryOrgRepo,
  OrgDbRepo,
  validateSeatRolesCount,
  type OrgChart,
  type OrgSeat,
} from '../src/modules/org';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Milestone 4 Empirical Challenger Stress Harness (EOS Org-Engine)', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. Primary Chart Immutability & Protection
  // ===========================================================================
  describe('1. Primary Chart Immutability & Protection', () => {
    it('1.1 Attempting to delete primary chart by ID returns HTTP 400 Bad Request', async () => {
      // Fetch primary chart to obtain its real ID
      const getReq = new Request('http://localhost/api/workspaces/ws_main/org/charts/primary');
      const getRes = await app.fetch(getReq as any, env);
      expect(getRes.status).toBe(200);
      const getBody = (await getRes.json()) as any;
      const primaryChartId = getBody.chart.id;
      expect(primaryChartId).toBeDefined();

      // Delete by real primary chart ID
      const delReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/${primaryChartId}`,
        { method: 'DELETE' }
      );
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(400);
      const delBody = (await delRes.json()) as any;
      expect(delBody.error).toMatch(/Primary.*forbidden/i);
    });

    it('1.2 Attempting to delete via /api/workspaces/:ws/org/charts/primary endpoint', async () => {
      const delReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/primary',
        { method: 'DELETE' }
      );
      const delRes = await app.fetch(delReq as any, env);
      // Notice: Check status code behavior
      // If endpoint is missing or treats "primary" as chartId, verify exact response
      const status = delRes.status;
      const body = (await delRes.json()) as any;
      // We empirically record whether it returns 400 or 404
      expect([400, 404]).toContain(status);
    });

    it('1.3 Direct repository deleteChart rejects deletion of primary chart', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_custom');
      await expect(repo.deleteChart(primary.chart.id)).rejects.toThrow(/primary/i);
    });

    it('1.4 Auto-seeded primary in new workspace cannot be deleted', async () => {
      const newWs = `ws_new_${Date.now()}`;
      const getReq = new Request(`http://localhost/api/workspaces/${newWs}/org/charts/primary`);
      const getRes = await app.fetch(getReq as any, env);
      expect(getRes.status).toBe(200);
      const body = (await getRes.json()) as any;
      const primaryId = body.chart.id;

      const delReq = new Request(
        `http://localhost/api/workspaces/${newWs}/org/charts/${primaryId}`,
        { method: 'DELETE' }
      );
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(400);
      expect((await delRes.json() as any).error).toMatch(/Primary.*forbidden/i);
    });

    it('1.5 Deletion of draft chart succeeds cleanly with HTTP 200', async () => {
      // Create a draft chart
      const createReq = new Request('http://localhost/api/workspaces/ws_main/org/charts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Expendable Draft Chart',
          chartType: 'draft',
        }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as any;
      const draftId = created.chart.id;

      // Delete the draft chart
      const delReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/${draftId}`,
        { method: 'DELETE' }
      );
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(200);
      const delBody = (await delRes.json()) as any;
      expect(delBody.success).toBe(true);
      expect(delBody.deletedChartId).toBe(draftId);

      // Verify chart no longer exists
      const getReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/${draftId}`
      );
      const getRes = await app.fetch(getReq as any, env);
      expect(getRes.status).toBe(404);
    });
  });

  // ===========================================================================
  // 2. Deep-Clone Duplication
  // ===========================================================================
  describe('2. Deep-Clone Duplication', () => {
    it('2.1 Deep-clones chart with hierarchical seats, remapping all parent-child references', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_clone_test');

      // Add a 3rd-level subordinate under operations
      const opsSeat = primary.seats.find((s) => s.title.includes('Operations'))!;
      const devSeat = await repo.createSeat({
        chartId: primary.chart.id,
        workspaceId: 'ws_clone_test',
        title: 'Senior Edge Architect',
        department: 'Operations',
        parentSeatId: opsSeat.id,
        roles: ['Cloudflare Workers WASM', 'Edge SQLite D1 optimizations'],
      });

      // Duplicate the chart
      const cloned = await repo.duplicateChart(primary.chart.id, '2027 Visionary Plan');
      expect(cloned.chart.id).not.toBe(primary.chart.id);
      expect(cloned.chart.title).toBe('2027 Visionary Plan');
      expect(cloned.chart.chart_type).toBe('draft');
      expect(cloned.chart.is_primary).toBe(0);
      expect(cloned.seats.length).toBe(primary.seats.length + 1);

      // Verify all seat IDs are new
      const oldSeatIds = new Set(primary.seats.map((s) => s.id));
      oldSeatIds.add(devSeat.id);
      for (const cs of cloned.seats) {
        expect(oldSeatIds.has(cs.id)).toBe(false);
      }

      // Verify hierarchy preservation across all levels
      const clonedVis = cloned.seats.find((s) => s.title === 'Visionary')!;
      const clonedInt = cloned.seats.find((s) => s.title.includes('Integrator'))!;
      const clonedOps = cloned.seats.find((s) => s.title.includes('Operations'))!;
      const clonedDev = cloned.seats.find((s) => s.title === 'Senior Edge Architect')!;

      expect(clonedVis.parent_seat_id).toBeNull();
      expect(clonedInt.parent_seat_id).toBe(clonedVis.id);
      expect(clonedOps.parent_seat_id).toBe(clonedInt.id);
      expect(clonedDev.parent_seat_id).toBe(clonedOps.id);
    });

    it('2.2 Duplication via REST API POST /:ws/org/charts/:chartId/duplicate returns HTTP 201', async () => {
      const dupReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/duplicate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newChartName: 'Reorg Q1 Draft' }),
        }
      );
      const dupRes = await app.fetch(dupReq as any, env);
      expect(dupRes.status).toBe(201);
      const dupBody = (await dupRes.json()) as any;
      expect(dupBody.chart.chart_type).toBe('draft');
      expect(dupBody.chart.is_primary).toBe(0);
      expect(dupBody.chart.title).toBe('Reorg Q1 Draft');
      expect(dupBody.seats.length).toBeGreaterThan(0);
    });

    it('2.3 Mutating cloned seats does NOT mutate original chart seats (deep copy independence)', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_mut_test');
      const origVis = primary.seats.find((s) => s.title === 'Visionary')!;

      const cloned = await repo.duplicateChart(primary.chart.id, 'Scenario B');
      const clonedVis = cloned.seats.find((s) => s.title === 'Visionary')!;

      // Mutate cloned seat
      await repo.updateSeat(cloned.chart.id, clonedVis.id, {
        title: 'Executive Chairman & Visionary',
        roles: ['Strategic M&A', 'Board leadership'],
      });

      // Verify original seat remains unchanged
      const origCheck = await repo.getChart(primary.chart.id);
      const origVisCheck = origCheck?.seats.find((s) => s.id === origVis.id)!;
      expect(origVisCheck.title).toBe('Visionary');
      expect(origVisCheck.roles.length).toBe(5);
    });

    it('2.4 Duplicating an empty chart with 0 seats produces valid draft with 0 seats', async () => {
      const repo = new MemoryOrgRepo();
      const emptyChart = await repo.createChart({
        workspaceId: 'ws_empty_test',
        title: 'Blank Canvas Chart',
        chartType: 'draft',
      });
      const cloned = await repo.duplicateChart(emptyChart.id, 'Blank Canvas Copy');
      expect(cloned.chart.id).not.toBe(emptyChart.id);
      expect(cloned.seats.length).toBe(0);
    });
  });

  // ===========================================================================
  // 3. Draft Promotion & Atomic Swap
  // ===========================================================================
  describe('3. Draft Promotion & Atomic Swap', () => {
    it('3.1 Promotes draft chart to primary and demotes previous primary to draft atomically', async () => {
      const repo = new MemoryOrgRepo();
      const primaryBefore = await repo.getPrimaryChart('ws_swap_test');
      expect(primaryBefore.chart.is_primary).toBe(1);

      // Create draft
      const draft = await repo.duplicateChart(primaryBefore.chart.id, 'Target Org Architecture');
      expect(draft.chart.is_primary).toBe(0);

      // Promote draft
      const promoted = await repo.publishDraftChart(draft.chart.id);
      expect(promoted.id).toBe(draft.chart.id);
      expect(promoted.is_primary).toBe(1);
      expect(promoted.chart_type).toBe('primary');

      // Verify previous primary is demoted to draft
      const oldPrimaryCheck = await repo.getChart(primaryBefore.chart.id);
      expect(oldPrimaryCheck?.chart.is_primary).toBe(0);
      expect(oldPrimaryCheck?.chart.chart_type).toBe('draft');

      // Verify exactly ONE primary chart exists in workspace
      const allCharts = await repo.getCharts('ws_swap_test');
      const primaryCount = allCharts.filter((c) => c.is_primary === 1 || c.isPrimary === 1).length;
      expect(primaryCount).toBe(1);
    });

    it('3.2 Promotion via REST API POST /:ws/org/charts/:chartId/publish', async () => {
      // Step 1: Duplicate primary to create a draft
      const dupReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/duplicate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newChartName: 'New Operating Model' }),
        }
      );
      const dupRes = await app.fetch(dupReq as any, env);
      expect(dupRes.status).toBe(201);
      const dupBody = (await dupRes.json()) as any;
      const newDraftId = dupBody.chart.id;

      // Step 2: Publish new draft to primary
      const pubReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/${newDraftId}/publish`,
        { method: 'POST' }
      );
      const pubRes = await app.fetch(pubReq as any, env);
      expect(pubRes.status).toBe(200);
      const pubBody = (await pubRes.json()) as any;
      expect(pubBody.chart.is_primary).toBe(1);

      // Step 3: Verify old primary is now draft and can be deleted
      const delOldReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary',
        { method: 'DELETE' }
      );
      const delOldRes = await app.fetch(delOldReq as any, env);
      expect(delOldRes.status).toBe(200);

      // Step 4: Verify new primary CANNOT be deleted
      const delNewReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/${newDraftId}`,
        { method: 'DELETE' }
      );
      const delNewRes = await app.fetch(delNewReq as any, env);
      expect(delNewRes.status).toBe(400);
    });

    it('3.3 Publishing an already-primary chart is an idempotent no-op returning 200', async () => {
      const pubReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/publish',
        { method: 'POST' }
      );
      const pubRes = await app.fetch(pubReq as any, env);
      expect(pubRes.status).toBe(200);
      const body = (await pubRes.json()) as any;
      expect(body.message).toMatch(/already Primary/i);
    });

    it('3.4 Publishing a non-existent chart returns HTTP 404', async () => {
      const pubReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_non_existent_999/publish',
        { method: 'POST' }
      );
      const pubRes = await app.fetch(pubReq as any, env);
      expect(pubRes.status).toBe(404);
    });
  });

  // ===========================================================================
  // 4. SVG Export Verification
  // ===========================================================================
  describe('4. SVG Export Verification', () => {
    it('4.1 GET /:ws/org/charts/:chartId/export/svg returns valid standalone SVG with correct headers', async () => {
      const req = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/export/svg'
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('image/svg+xml');
      expect(res.headers.get('content-disposition')).toContain('accountability-chart-ch_primary.svg');

      const svgText = await res.text();
      // XML declaration
      expect(svgText).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      // SVG root tag
      expect(svgText).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      // Background rects and card rects
      expect(svgText).toContain('<rect');
      // Connector paths
      expect(svgText).toContain('<path d="M');
      // Closing tag
      expect(svgText).toContain('</svg>');
    });

    it('4.2 XML syntax validation: tags are properly closed and attribute values quoted', () => {
      const chart: OrgChart = {
        id: 'ch_test_svg',
        workspace_id: 'ws_test',
        title: 'Acme Holdings Accountability Chart',
        chart_type: 'primary',
        is_primary: 1,
      };
      const seats = createDefaultEosSeats('ch_test_svg', 'ws_test');
      seats[1].parent_seat_id = seats[0].id;
      for (let i = 2; i < seats.length; i++) {
        seats[i].parent_seat_id = seats[1].id;
      }

      const svg = exportChartToSvg(chart, seats);

      // Check balanced svg tags
      const openSvg = (svg.match(/<svg/g) || []).length;
      const closeSvg = (svg.match(/<\/svg>/g) || []).length;
      expect(openSvg).toBe(1);
      expect(closeSvg).toBe(1);

      // Verify connectors group and cards group exist
      expect(svg).toContain('<g id="connectors">');
      expect(svg).toContain('<g id="cards">');

      // Verify all seat IDs are present
      for (const s of seats) {
        expect(svg).toContain(`id="seat-${s.id}"`);
      }
    });

    it('4.3 Special character XML escaping handles &, <, >, ", and \' in titles and roles', () => {
      const chart: OrgChart = {
        id: 'ch_special',
        workspace_id: 'ws_special',
        title: 'R&D <Innovation> "Lab" & \'Ventures\'',
        chart_type: 'draft',
        is_primary: 0,
      };
      const seats: OrgSeat[] = [
        {
          id: 'seat_adv',
          chart_id: 'ch_special',
          title: 'VP of R&D & <Emerging Tech>',
          department: 'R&D & Engineering',
          assigneeName: 'Alex O\'Connor & "Partners"',
          gwc_status: 'meets_bar',
          order_index: 0,
          roles: [
            'Lead R&D & Tech scouting',
            'Handle <strict> compliance & P&L',
            'Deliver "Zero defect" software',
          ],
        },
      ];

      const svg = exportChartToSvg(chart, seats);

      // Verify XML escaping
      expect(svg).toContain('R&amp;D &lt;Innovation&gt; &quot;Lab&quot; &amp; &apos;Ventures&apos;');
      expect(svg).toContain('VP of R&amp;D &amp; &lt;Emerging Tech&gt;');
      expect(svg).toContain('Alex O&apos;Connor &amp; &quot;Partners&quot;');
      expect(svg).toContain('Lead R&amp;D &amp; Tech scouting');
      expect(svg).toContain('Handle &lt;strict&gt; compliance &amp; P&amp;L');
      expect(svg).toContain('&quot;Zero defect&quot;');

      // Verify unescaped raw special characters do NOT exist in text nodes
      expect(svg).not.toContain('<Emerging Tech>');
      expect(svg).not.toContain('O\'Connor');
    });

    it('4.4 Standalone SVG export on empty chart produces clean diagram with header', () => {
      const emptyChart: OrgChart = {
        id: 'ch_empty',
        workspace_id: 'ws_empty',
        title: 'Empty Organization Canvas',
        chart_type: 'draft',
        is_primary: 0,
      };
      const svg = exportChartToSvg(emptyChart, []);
      expect(svg).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain('Empty Organization Canvas');
      expect(svg).toContain('DRAFT SCENARIO');
      expect(svg).toContain('</svg>');
    });
  });

  // ===========================================================================
  // 5. Stress & Edge Scenarios (5 Roles Invariant, Cycles, Reparenting)
  // ===========================================================================
  describe('5. Stress & Invariant Validation', () => {
    it('5.1 Seat roles constraint: strictly rejects 6 or more roles on creation and update', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_roles_test');

      // Create with 5 roles: OK
      const validSeat = await repo.createSeat({
        chartId: primary.chart.id,
        title: 'Focus Seat',
        roles: ['R1', 'R2', 'R3', 'R4', 'R5'],
      });
      expect(validSeat.roles.length).toBe(5);

      // Create with 6 roles: throws
      await expect(
        repo.createSeat({
          chartId: primary.chart.id,
          title: 'Unfocused Seat',
          roles: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'],
        })
      ).rejects.toThrow(/at most 5/i);

      // Update with 6 roles: throws
      await expect(
        repo.updateSeat(primary.chart.id, validSeat.id, {
          roles: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'],
        })
      ).rejects.toThrow(/at most 5/i);
    });

    it('5.2 Circular hierarchy detection prevents cycle creation on seat update', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_cycle_test');
      const vis = primary.seats.find((s) => s.title === 'Visionary')!;
      const int = primary.seats.find((s) => s.title.includes('Integrator'))!;

      // Attempt to make Visionary report to Integrator (cycle! int reports to vis)
      await expect(
        repo.updateSeat(primary.chart.id, vis.id, {
          parentSeatId: int.id,
        })
      ).rejects.toThrow(/cycle detected/i);
    });

    it('5.3 Deleting an intermediate seat reparents all children to grandparent', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_reparent_test');
      const vis = primary.seats.find((s) => s.title === 'Visionary')!;
      const int = primary.seats.find((s) => s.title.includes('Integrator'))!;
      const ops = primary.seats.find((s) => s.title.includes('Operations'))!;
      const sales = primary.seats.find((s) => s.title.includes('Sales'))!;

      expect(ops.parent_seat_id).toBe(int.id);
      expect(sales.parent_seat_id).toBe(int.id);

      // Delete Integrator seat
      const deleted = await repo.deleteSeat(primary.chart.id, int.id);
      expect(deleted).toBe(true);

      // Check updated chart: Ops and Sales now report directly to Visionary
      const chartAfter = await repo.getChart(primary.chart.id);
      const opsAfter = chartAfter?.seats.find((s) => s.id === ops.id);
      const salesAfter = chartAfter?.seats.find((s) => s.id === sales.id);
      expect(opsAfter?.parent_seat_id).toBe(vis.id);
      expect(salesAfter?.parent_seat_id).toBe(vis.id);
    });

    it('5.4 Large tree layout scalability (100 seats in multi-level org)', () => {
      const seats: OrgSeat[] = [];
      const rootId = 'seat_root';
      seats.push({
        id: rootId,
        chart_id: 'ch_large',
        title: 'CEO',
        department: 'Executive',
        order_index: 0,
        gwc_status: 'meets_bar',
        roles: ['Vision'],
      });

      // 9 VPs
      const vpIds: string[] = [];
      for (let v = 1; v <= 9; v++) {
        const vpId = `seat_vp_${v}`;
        vpIds.push(vpId);
        seats.push({
          id: vpId,
          chart_id: 'ch_large',
          parent_seat_id: rootId,
          title: `VP ${v}`,
          department: `Dept ${v}`,
          order_index: v,
          gwc_status: 'meets_bar',
          roles: ['Leadership'],
        });

        // 10 team members per VP = 90 team members -> total 100 seats
        for (let m = 1; m <= 10; m++) {
          seats.push({
            id: `seat_tm_${v}_${m}`,
            chart_id: 'ch_large',
            parent_seat_id: vpId,
            title: `Member ${v}.${m}`,
            department: `Dept ${v}`,
            order_index: m,
            gwc_status: 'meets_bar',
            roles: ['Execution'],
          });
        }
      }

      expect(seats.length).toBe(100);

      const start = performance.now();
      const layout = computeLayoutFromSeats(seats);
      const duration = performance.now() - start;

      expect(duration).toBeLessThan(50); // <50ms for 100 nodes
      expect(layout.nodes.length).toBe(100);
      expect(layout.connectors.length).toBe(99);
      expect(layout.totalWidth).toBeGreaterThan(0);
      expect(layout.totalHeight).toBeGreaterThan(0);
    });

    it('5.5 Deleting root seat reparents direct reports to null (new root roots)', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_root_del');
      const vis = primary.seats.find((s) => s.title === 'Visionary')!;
      const int = primary.seats.find((s) => s.title.includes('Integrator'))!;

      expect(int.parent_seat_id).toBe(vis.id);

      // Delete root Visionary seat
      await repo.deleteSeat(primary.chart.id, vis.id);

      const chartAfter = await repo.getChart(primary.chart.id);
      const intAfter = chartAfter?.seats.find((s) => s.id === int.id);
      expect(intAfter?.parent_seat_id).toBeNull();
    });

    it('5.6 Rapid repeated chart duplication generates 100% unique chart and seat IDs', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_rapid_clone');

      const seenChartIds = new Set<string>([primary.chart.id]);
      const seenSeatIds = new Set<string>(primary.seats.map((s) => s.id));

      for (let i = 0; i < 15; i++) {
        const cloned = await repo.duplicateChart(primary.chart.id, `Cloned Scenario ${i + 1}`);
        expect(seenChartIds.has(cloned.chart.id)).toBe(false);
        seenChartIds.add(cloned.chart.id);

        for (const s of cloned.seats) {
          expect(seenSeatIds.has(s.id)).toBe(false);
          seenSeatIds.add(s.id);
        }
      }
    });

    it('5.7 OrgDbRepo integration with D1 database binding', async () => {
      const dbRepo = new OrgDbRepo(env.DB);
      const primary = await dbRepo.getPrimaryChart('ws_d1_test');
      expect(primary.chart.is_primary).toBe(1);
      expect(primary.seats.length).toBe(6);

      const draft = await dbRepo.duplicateChart(primary.chart.id, 'D1 Draft Reorg');
      expect(draft.chart.chart_type).toBe('draft');
      expect(draft.seats.length).toBe(6);

      const promoted = await dbRepo.publishDraftChart(draft.chart.id);
      expect(promoted.is_primary).toBe(1);

      // Verify old primary demoted
      const oldCheck = await dbRepo.getChart(primary.chart.id);
      expect(oldCheck?.chart.is_primary).toBe(0);
    });
  });
});

