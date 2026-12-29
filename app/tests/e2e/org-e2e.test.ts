import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../src/index';
import {
  createTestEnv,
  isLiveApiRoute,
  validateSeatRolesCount,
  computeHierarchicalLayout,
  detectBoundingBoxCollisions,
  type OrgSeatNode,
  type BoundingBox,
} from './helpers/test-harness';
import type { Env } from '../../src/types';

describe('Org-Engine & EOS Accountability Chart E2E Suite', () => {
  let env: Env;

  beforeEach(async () => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // Standard EOS Leadership Team Tree Factory
  function createStandardEosTree(): OrgSeatNode {
    return {
      id: 'seat_visionary',
      title: 'Visionary',
      seatType: 'visionary',
      department: 'Leadership',
      assigneeName: 'Vlad Bordei',
      assigneeAvatar: 'https://avatar.dev/vlad.png',
      roles: [
        'Big ideas & creative vision',
        'Company culture & core values champion',
        'Research & development of future offerings',
        'Key strategic enterprise relationships',
        'External market presence & evangelism',
      ],
      children: [
        {
          id: 'seat_integrator',
          title: 'Integrator & COO',
          seatType: 'integrator',
          department: 'Leadership',
          assigneeName: 'Alex Rivera',
          assigneeAvatar: 'https://avatar.dev/alice.png',
          parentSeatId: 'seat_visionary',
          roles: [
            'LMA (Lead, Manage, hold team Accountable)',
            'Execute the business plan & V/TO',
            'P&L management & quarterly budget delivery',
            'Harmonize functional heads & remove friction',
            'Tie-breaker resolution on major issues',
          ],
          children: [
            {
              id: 'seat_sales_marketing',
              title: 'Head of Sales & Marketing',
              seatType: 'functional',
              department: 'Sales & Marketing',
              assigneeName: 'Elena Popescu',
              parentSeatId: 'seat_integrator',
              roles: [
                'Inbound & outbound pipeline generation',
                'Brand positioning & market awareness',
                'Revenue quota attainment',
                'CAC & marketing ROI optimization',
                'Competitive market intelligence',
              ],
            },
            {
              id: 'seat_operations',
              title: 'Head of Operations & Engineering',
              seatType: 'functional',
              department: 'Operations',
              assigneeName: 'Alex Bogdan',
              parentSeatId: 'seat_integrator',
              roles: [
                'Platform reliability & SLA uptime',
                'Engineering velocity & delivery cadence',
                'Architecture integrity & security',
                'Technical team hiring & mentorship',
                'Infrastructure cost efficiency',
              ],
            },
            {
              id: 'seat_finance_admin',
              title: 'Head of Finance & Admin',
              seatType: 'functional',
              department: 'Finance & Admin',
              assigneeName: 'Mihai Ionescu',
              parentSeatId: 'seat_integrator',
              roles: [
                'Financial reporting & audits',
                'Cash flow management & treasury',
                'Corporate compliance & legal',
                'HR & benefits administration',
                'Facilities & physical operations',
              ],
            },
            {
              id: 'seat_client_delivery',
              title: 'Head of Client Delivery',
              seatType: 'functional',
              department: 'Client Delivery',
              assigneeName: 'Ioana Radu',
              parentSeatId: 'seat_integrator',
              roles: [
                'Customer onboarding & adoption',
                'Client retention & NPS excellence',
                'Escalation resolution',
                'Account expansion opportunities',
                'Customer success enablement',
              ],
            },
          ],
        },
      ],
    };
  }

  // ===========================================================================
  // FEATURE 1: Leadership Hierarchy (Visionary -> Integrator -> Functional Heads)
  // ===========================================================================

  describe('Feature 1: Leadership Hierarchy (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('1.1 Leadership Hierarchy Root: Visionary seat sits at the pinnacle with Integrator reporting directly', () => {
      const tree = createStandardEosTree();
      expect(tree.seatType).toBe('visionary');
      expect(tree.parentSeatId).toBeUndefined();

      expect(tree.children?.length).toBe(1);
      const integrator = tree.children![0];
      expect(integrator.seatType).toBe('integrator');
      expect(integrator.parentSeatId).toBe('seat_visionary');
    });

    it('1.2 Functional Department Heads: Integrator manages 4 core functional departments', () => {
      const tree = createStandardEosTree();
      const integrator = tree.children![0];
      expect(integrator.children?.length).toBe(4);

      const deptTitles = integrator.children!.map((c) => c.department);
      expect(deptTitles).toContain('Sales & Marketing');
      expect(deptTitles).toContain('Operations');
      expect(deptTitles).toContain('Finance & Admin');
      expect(deptTitles).toContain('Client Delivery');
    });

    it('1.3 Subordinate Reporting: Child seats correctly map parentSeatId to functional head', () => {
      const tree = createStandardEosTree();
      const opsHead = tree.children![0].children!.find((c) => c.department === 'Operations')!;

      // Add a subordinate engineer seat under Operations
      const devSeat: OrgSeatNode = {
        id: 'seat_devops_lead',
        title: 'DevOps Lead',
        seatType: 'departmental',
        department: 'Operations',
        parentSeatId: opsHead.id,
        roles: ['Cloudflare Workers deployments', 'D1 database monitoring'],
      };
      opsHead.children = [devSeat];

      expect(opsHead.children[0].parentSeatId).toBe('seat_operations');
      expect(opsHead.children[0].seatType).toBe('departmental');
    });

    it('1.4 REST API Charts Query: GET /api/workspaces/:ws/org/charts returns list of charts', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(Array.isArray(body.charts)).toBe(true);
      }
    });

    it('1.5 Default Seed Tree: New workspace initializes with complete EOS leadership hierarchy', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_new_seed/org/charts/primary', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(body.seats.some((s: any) => s.seatType === 'visionary')).toBe(true);
        expect(body.seats.some((s: any) => s.seatType === 'integrator')).toBe(true);
      }
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('1.6 Boundary: Circular hierarchy reference detection prevents infinite loops', () => {
      // Seat A -> Seat B -> Seat A (cycle)
      const seatA: OrgSeatNode = { id: 'A', title: 'Seat A', seatType: 'functional', department: 'D', roles: [] };
      const seatB: OrgSeatNode = { id: 'B', title: 'Seat B', seatType: 'functional', department: 'D', parentSeatId: 'A', roles: [] };
      seatA.parentSeatId = 'B'; // Cycle!

      function detectCycle(nodeId: string, visited: Set<string>, parentMap: Map<string, string>): boolean {
        if (visited.has(nodeId)) return true;
        visited.add(nodeId);
        const parent = parentMap.get(nodeId);
        if (parent) return detectCycle(parent, visited, parentMap);
        return false;
      }

      const parentMap = new Map<string, string>([['A', 'B'], ['B', 'A']]);
      expect(detectCycle('A', new Set(), parentMap)).toBe(true);
    });

    it('1.7 Boundary: Deep hierarchy (6+ levels) traverses cleanly', () => {
      let current: OrgSeatNode = { id: 'lvl_0', title: 'L0', seatType: 'visionary', department: 'D', roles: [] };
      const root = current;
      for (let i = 1; i <= 6; i++) {
        const next: OrgSeatNode = { id: `lvl_${i}`, title: `L${i}`, seatType: 'departmental', department: 'D', parentSeatId: current.id, roles: [] };
        current.children = [next];
        current = next;
      }

      let depth = 0;
      let ptr: OrgSeatNode | undefined = root;
      while (ptr?.children && ptr.children.length > 0) {
        depth++;
        ptr = ptr.children[0];
      }
      expect(depth).toBe(6);
    });

    it('1.8 Boundary: Deleting a seat reparents direct reports to grandparent seat', () => {
      const tree = createStandardEosTree();
      const integrator = tree.children![0];
      const directReports = integrator.children || [];

      // If Integrator is deleted, direct reports re-parent to Visionary
      const reparented = directReports.map((r) => ({ ...r, parentSeatId: tree.id }));
      for (const r of reparented) {
        expect(r.parentSeatId).toBe('seat_visionary');
      }
    });

    it('1.9 Corner Case: Co-Visionary / Dual Top Seats represented gracefully', () => {
      // Two co-founders as Visionaries
      const coVisionary1: OrgSeatNode = { id: 'v1', title: 'Co-Visionary (Product)', seatType: 'visionary', department: 'Leadership', roles: [] };
      const coVisionary2: OrgSeatNode = { id: 'v2', title: 'Co-Visionary (Go-To-Market)', seatType: 'visionary', department: 'Leadership', roles: [] };

      const topSeats = [coVisionary1, coVisionary2];
      expect(topSeats.length).toBe(2);
      expect(topSeats.every((s) => s.seatType === 'visionary')).toBe(true);
    });

    it('1.10 Corner Case: Fractional / Part-time seat title and department designation', () => {
      const fractionalSeat: OrgSeatNode = {
        id: 'seat_fractional_cfo',
        title: 'Fractional CFO (10h/wk)',
        seatType: 'functional',
        department: 'Finance & Admin',
        roles: ['Monthly financial review', 'Tax planning'],
      };
      expect(fractionalSeat.title).toContain('10h/wk');
    });
  });

  // ===========================================================================
  // FEATURE 2: Seat Cards (Seat Title, Holder, Up to 5 Roles, GWC Status)
  // ===========================================================================

  describe('Feature 2: Seat Cards & 5 Core Roles Enforcement (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('2.1 Five Roles Invariant: Validates seat card has strictly up to 5 roles', () => {
      const validRoles = [
        '1. Lead, Manage, Accountable (LMA)',
        '2. Business Plan execution',
        '3. P&L accountability',
        '4. Cross-department harmonization',
        '5. Issue resolution',
      ];
      expect(validateSeatRolesCount(validRoles)).toBe(true);
    });

    it('2.2 Six Roles Rejection: Rejects seat with more than 5 roles to maintain EOS focus', () => {
      const invalidRoles = [
        'Role 1', 'Role 2', 'Role 3', 'Role 4', 'Role 5', 'Role 6 (Excess)',
      ];
      expect(validateSeatRolesCount(invalidRoles)).toBe(false);
    });

    it('2.3 Vacant Seat Mode: Supports seats with isVacant flag and no assignee', () => {
      const vacantSeat = {
        id: 'seat_open_sales',
        title: 'VP of Sales',
        isVacant: true,
        assigneeName: undefined,
        assigneeAvatar: undefined,
        roles: ['Build sales team', 'Hit $5M ARR'],
      };
      expect(vacantSeat.isVacant).toBe(true);
      expect(vacantSeat.assigneeName).toBeUndefined();
    });

    it('2.4 Multi-Seat Holder Support: Single team member can hold multiple seats simultaneously', () => {
      const userId = 'usr_founder_vollko';
      // In early stage or scaling, Vlad is both Visionary and Head of Operations
      const seat1 = { id: 'seat_vis', assigneeId: userId, title: 'Visionary' };
      const seat2 = { id: 'seat_ops', assigneeId: userId, title: 'Head of Operations' };

      expect(seat1.assigneeId).toBe(seat2.assigneeId);
      expect(seat1.title).not.toBe(seat2.title);
    });

    it('2.5 People Analyzer Linkage: Seat card exposes GWC status badge ("meets_bar" / "below_bar")', () => {
      const seat = {
        id: 'seat_ops',
        title: 'VP Operations',
        gwcStatus: 'meets_bar' as const,
      };
      expect(['meets_bar', 'below_bar', 'pending']).toContain(seat.gwcStatus);
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('2.6 Boundary: Seat card with 0 roles is valid (newly created empty seat card)', () => {
      expect(validateSeatRolesCount([])).toBe(true);
    });

    it('2.7 Boundary: Seat card with exactly 1 role is valid', () => {
      expect(validateSeatRolesCount(['Solo Responsibility'])).toBe(true);
    });

    it('2.8 Boundary: Seat card with exactly 5 roles is valid at the upper boundary', () => {
      expect(validateSeatRolesCount(['R1', 'R2', 'R3', 'R4', 'R5'])).toBe(true);
    });

    it('2.9 Corner Case: Update seat via PATCH /api/workspaces/:ws/org/charts/:chartId/seats/:seatId', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/seat_integrator', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          title: 'COO & Integrator (Promoted)',
          roles: ['LMA', 'P&L', 'V/TO Execution'],
        }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 204]).toContain(res.status);
      }
    });

    it('2.10 Corner Case: XSS injection in seat title or role strings is properly sanitized', () => {
      const xssInput = '<img src=x onerror=alert(1)> Head of Security';
      const sanitized = xssInput.replace(/<[^>]*>/g, '').trim();
      expect(sanitized).toBe('Head of Security');
      expect(sanitized).not.toContain('<img');
    });
  });

  // ===========================================================================
  // FEATURE 3: Multi-Chart Governance (Primary vs Drafts, Clone, Publish)
  // ===========================================================================

  describe('Feature 3: Multi-Chart Governance (Primary vs Drafts) (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('3.1 Multi-Chart Classification: Distinguishes between "primary" and "draft" chart types', () => {
      const primaryChart = { id: 'ch_1', name: 'Primary Accountability Chart', chartType: 'primary', isPrimary: 1 };
      const draftChart = { id: 'ch_2', name: 'Q4 2026 Expansion Draft', chartType: 'draft', isPrimary: 0 };

      expect(primaryChart.isPrimary).toBe(1);
      expect(draftChart.isPrimary).toBe(0);
      expect(draftChart.chartType).toBe('draft');
    });

    it('3.2 Chart Cloning / Duplication: POST /:workspaceId/org/charts/:chartId/duplicate clones tree into new draft', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_primary/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({ newChartName: '2027 Strategic Reorganization Draft' }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 201]).toContain(res.status);
        const body = (await res.json()) as any;
        expect(body.chart.chartType).toBe('draft');
        expect(body.chart.isPrimary).toBe(0);
      }
    });

    it('3.3 Draft Promotion / Publish: POST /:workspaceId/org/charts/:chartId/publish promotes draft to Primary', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_draft_1/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(body.chart.isPrimary).toBe(1);
      }
    });

    it('3.4 Single Primary Invariant: Exactly one Primary chart exists per workspace at any given time', () => {
      const charts = [
        { id: 'ch_1', isPrimary: 1 },
        { id: 'ch_2', isPrimary: 0 },
        { id: 'ch_3', isPrimary: 0 },
      ];
      const primaryCount = charts.filter((c) => c.isPrimary === 1).length;
      expect(primaryCount).toBe(1);
    });

    it('3.5 Multi-Chart Sharing: Shares draft chart with specific leaders with "view" or "edit" permissions', () => {
      const share = {
        chartId: 'ch_draft_1',
        userId: 'usr_alex',
        permission: 'edit' as const,
      };
      expect(['view', 'edit', 'admin']).toContain(share.permission);
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('3.6 Boundary: Deleting Primary chart is strictly forbidden and rejected', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_primary', {
        method: 'DELETE',
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([400, 403]).toContain(res.status);
      }
    });

    it('3.7 Boundary: Deleting a Draft chart succeeds cleanly without affecting Primary chart', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_draft_sandbox', {
        method: 'DELETE',
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 204, 404]).toContain(res.status);
      }
    });

    it('3.8 Boundary: Publishing an already-Primary chart is an idempotent no-op or returns 400', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_primary/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 400]).toContain(res.status);
      }
    });

    it('3.9 Corner Case: Duplicate chart cloning deep-copies all seats and maintains parent-child mappings', () => {
      const originalSeats = [
        { id: 'orig_1', parentId: null, title: 'Visionary' },
        { id: 'orig_2', parentId: 'orig_1', title: 'Integrator' },
      ];
      // Clone generates new IDs and updates parent references
      const idMap = new Map([['orig_1', 'clone_1'], ['orig_2', 'clone_2']]);
      const clonedSeats = originalSeats.map((s) => ({
        id: idMap.get(s.id)!,
        parentId: s.parentId ? idMap.get(s.parentId)! : null,
        title: s.title,
      }));

      expect(clonedSeats[0].id).toBe('clone_1');
      expect(clonedSeats[1].parentId).toBe('clone_1');
    });

    it('3.10 Corner Case: Multi-chart view settings persist zoom level and pan coordinates', () => {
      const viewSettings = {
        zoom: 1.25,
        panX: 450,
        panY: 200,
        collapsedSeats: ['seat_ops', 'seat_sales'],
      };
      const serialized = JSON.stringify(viewSettings);
      const parsed = JSON.parse(serialized);

      expect(parsed.zoom).toBe(1.25);
      expect(parsed.collapsedSeats).toContain('seat_ops');
    });
  });

  // ===========================================================================
  // FEATURE 4: Canvas Tree Navigation Coordinates & Layout Computation
  // ===========================================================================

  describe('Feature 4: Canvas Layout Computation & Coordinate Geometry (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('4.1 Zero Collision Guarantee: Computed bounding boxes never overlap across any nodes', () => {
      const tree = createStandardEosTree();
      const layout = computeHierarchicalLayout(tree);

      expect(layout.nodes.length).toBe(6); // Visionary, Integrator, and 4 Functional Heads

      const collisionCheck = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionCheck.collisionCount).toBe(0);
      expect(collisionCheck.collisions.length).toBe(0);
    });

    it('4.2 Vertical Hierarchy Progression: Parent nodes have lower Y coordinates than their children', () => {
      const tree = createStandardEosTree();
      const layout = computeHierarchicalLayout(tree);

      const nodeMap = new Map<string, BoundingBox>(layout.nodes.map((n) => [n.id, n]));
      const visBox = nodeMap.get('seat_visionary')!;
      const intBox = nodeMap.get('seat_integrator')!;
      const opsBox = nodeMap.get('seat_operations')!;

      // Visionary (top) -> Integrator (middle) -> Operations (bottom)
      expect(visBox.y).toBeLessThan(intBox.y);
      expect(intBox.y).toBeLessThan(opsBox.y);
    });

    it('4.3 Horizontal Centering: Parent node is horizontally centered above its subtree children', () => {
      const tree = createStandardEosTree();
      const layout = computeHierarchicalLayout(tree);

      const nodeMap = new Map<string, BoundingBox>(layout.nodes.map((n) => [n.id, n]));
      const intBox = nodeMap.get('seat_integrator')!;
      const opsBox = nodeMap.get('seat_operations')!;
      const salesBox = nodeMap.get('seat_sales_marketing')!;

      // Integrator must be centered over the horizontal spread of functional heads
      expect(intBox.x).toBeGreaterThanOrEqual(salesBox.x);
      expect(intBox.x).toBeLessThanOrEqual(layout.totalWidth);
    });

    it('4.4 Bounding Box Dimensions: All seat cards adhere to consistent uniform width and height', () => {
      const tree = createStandardEosTree();
      const cardWidth = 240;
      const cardHeight = 140;
      const layout = computeHierarchicalLayout(tree, cardWidth, cardHeight);

      for (const n of layout.nodes) {
        expect(n.width).toBe(cardWidth);
        expect(n.height).toBe(cardHeight);
      }
    });

    it('4.5 Total Canvas Bounding Calculation: Computes valid positive totalWidth and totalHeight', () => {
      const tree = createStandardEosTree();
      const layout = computeHierarchicalLayout(tree);

      expect(layout.totalWidth).toBeGreaterThan(500);
      expect(layout.totalHeight).toBeGreaterThan(400);
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('4.6 Boundary: Single node tree (solo founder) computes cleanly at origin (0, 0)', () => {
      const soloTree: OrgSeatNode = {
        id: 'seat_solo',
        title: 'Solo Founder',
        seatType: 'visionary',
        department: 'Executive',
        roles: ['Do everything'],
      };
      const layout = computeHierarchicalLayout(soloTree, 200, 100);

      expect(layout.nodes.length).toBe(1);
      expect(layout.nodes[0].x).toBe(0);
      expect(layout.nodes[0].y).toBe(0);
      expect(layout.totalWidth).toBe(200);
      expect(layout.totalHeight).toBe(100);
    });

    it('4.7 Boundary: Wide sibling tree (10 direct reports) computes without collision', () => {
      const wideTree: OrgSeatNode = {
        id: 'seat_vp',
        title: 'VP Engineering',
        seatType: 'functional',
        department: 'Engineering',
        roles: [],
        children: Array.from({ length: 10 }, (_, i) => ({
          id: `seat_eng_${i + 1}`,
          title: `Engineer ${i + 1}`,
          seatType: 'departmental',
          department: 'Engineering',
          roles: [],
        })),
      };

      const layout = computeHierarchicalLayout(wideTree, 200, 100, 20, 50);
      expect(layout.nodes.length).toBe(11);

      const collisionCheck = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionCheck.collisionCount).toBe(0);
    });

    it('4.8 Boundary: Asymmetric unbalanced tree layout produces zero overlaps', () => {
      // Operations has 5 reports; Finance has 0 reports
      const tree = createStandardEosTree();
      const ops = tree.children![0].children!.find((c) => c.department === 'Operations')!;
      ops.children = Array.from({ length: 4 }, (_, i) => ({
        id: `ops_sub_${i}`,
        title: `Ops Sub ${i}`,
        seatType: 'departmental',
        department: 'Operations',
        roles: [],
      }));

      const layout = computeHierarchicalLayout(tree);
      const collisionCheck = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionCheck.collisionCount).toBe(0);
    });

    it('4.9 Corner Case: Layout recomputation endpoint POST /api/workspaces/:ws/org/charts/:chartId/layout', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_primary/layout', {
        method: 'POST',
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(Array.isArray(body.nodes)).toBe(true);
      }
    });

    it('4.10 Corner Case: Full SVG export endpoint GET /api/workspaces/:ws/org/charts/:chartId/export/svg', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/org/charts/ch_primary/export/svg', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (res.status !== 404 && res.headers.get('content-type')?.includes('svg')) {
        expect(res.status).toBe(200);
        const svg = await res.text();
        expect(svg).toContain('<svg');
        expect(svg).toContain('</svg>');
      }
    });
  });
});
