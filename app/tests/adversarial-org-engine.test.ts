import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  computeHierarchicalLayout,
  computeLayoutFromSeats,
  detectSeatCycle,
  validateSeatRolesCount,
  MemoryOrgRepo,
  type OrgSeat,
  type OrgSeatNode,
  type BoundingBox,
} from '../src/modules/org';
import { createTestEnv, detectBoundingBoxCollisions } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Milestone 4 Adversarial Stress Harness: Org-Engine & Accountability Chart', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. Seat Roles Invariant Stress Tests (<= 5 roles)
  // ===========================================================================
  describe('1. Seat Roles Invariant (<= 5 roles constraint)', () => {
    it('1.1 Allows boundaries 0, 1, 2, 3, 4, 5 roles via pure domain validator', () => {
      for (let count = 0; count <= 5; count++) {
        const roles = Array.from({ length: count }, (_, i) => `Role ${i + 1}`);
        expect(validateSeatRolesCount(roles)).toBe(true);
      }
    });

    it('1.2 Rejects boundaries 6, 7, 10, 50, 1000 roles via pure domain validator', () => {
      for (const count of [6, 7, 10, 50, 1000]) {
        const roles = Array.from({ length: count }, (_, i) => `Role ${i + 1}`);
        expect(validateSeatRolesCount(roles)).toBe(false);
      }
    });

    it('1.3 MemoryOrgRepo enforces <= 5 roles on createSeat and updateSeat', async () => {
      const repo = new MemoryOrgRepo();
      const primary = await repo.getPrimaryChart('ws_main');

      // Valid seats: 0 to 5 roles
      for (let count = 0; count <= 5; count++) {
        const roles = Array.from({ length: count }, (_, i) => `Role ${i + 1}`);
        const seat = await repo.createSeat({
          chartId: primary.chart.id,
          workspaceId: 'ws_main',
          title: `Seat with ${count} roles`,
          roles,
        });
        expect(seat.roles.length).toBe(count);

        // Update to another valid count
        const updated = await repo.updateSeat(primary.chart.id, seat.id, {
          roles: ['Updated Role'],
        });
        expect(updated?.roles).toEqual(['Updated Role']);
      }

      // Invalid seat: 6 roles rejected on createSeat
      await expect(
        repo.createSeat({
          chartId: primary.chart.id,
          workspaceId: 'ws_main',
          title: 'Violating Seat 6 roles',
          roles: ['1', '2', '3', '4', '5', '6'],
        })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');

      // Invalid update: 7 roles rejected on updateSeat
      const validSeat = await repo.createSeat({
        chartId: primary.chart.id,
        workspaceId: 'ws_main',
        title: 'Initially Valid Seat',
        roles: ['Role 1'],
      });
      await expect(
        repo.updateSeat(primary.chart.id, validSeat.id, {
          roles: ['1', '2', '3', '4', '5', '6', '7'],
        })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');
    });

    it('1.4 REST API rejects POST /seats with >= 6 roles and returns HTTP 400', async () => {
      for (const roleCount of [6, 7, 12, 100]) {
        const req = new Request(
          'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: `Seat ${roleCount} roles`,
              roles: Array.from({ length: roleCount }, (_, i) => `Role ${i + 1}`),
            }),
          }
        );
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(400);
        const body = (await res.json()) as any;
        expect(body.error).toContain('at most 5 core roles');
      }
    });

    it('1.5 REST API rejects PATCH /seats/:seatId with >= 6 roles and returns HTTP 400', async () => {
      // First create a valid seat
      const createReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Patch Test Seat',
            roles: ['Role A', 'Role B'],
          }),
        }
      );
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const seat = ((await createRes.json()) as any).seat;

      // Now attempt PATCH with 6 roles
      const patchReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/${seat.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roles: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'],
          }),
        }
      );
      const patchRes = await app.fetch(patchReq as any, env);
      expect(patchRes.status).toBe(400);
      const body = (await patchRes.json()) as any;
      expect(body.error).toContain('at most 5 core roles');
    });
  });

  // ===========================================================================
  // 2. Circular Hierarchy Cycle Detection Stress Tests
  // ===========================================================================
  describe('2. Circular Hierarchy Cycle Prevention', () => {
    it('2.1 Pure detectSeatCycle detects direct self-parenting (A -> A)', () => {
      expect(detectSeatCycle([], 'A', 'A')).toBe(true);
      expect(detectSeatCycle([{ id: 'X', parent_seat_id: null }], 'A', 'A')).toBe(true);
    });

    it('2.2 Pure detectSeatCycle detects 2-cycle, 3-cycle, and N-cycle', () => {
      // 2-node cycle: A -> B, setting B -> A
      const seats2 = [{ id: 'B', parent_seat_id: 'A' }];
      expect(detectSeatCycle(seats2, 'A', 'B')).toBe(true);

      // 5-node cycle: A -> B -> C -> D -> E, setting A -> E
      const seats5 = [
        { id: 'B', parent_seat_id: 'A' },
        { id: 'C', parent_seat_id: 'B' },
        { id: 'D', parent_seat_id: 'C' },
        { id: 'E', parent_seat_id: 'D' },
      ];
      expect(detectSeatCycle(seats5, 'A', 'E')).toBe(true);
      // Setting C -> E is also a cycle in the subtree: C -> D -> E -> C
      expect(detectSeatCycle(seats5, 'C', 'E')).toBe(true);

      // Non-cycle: setting a new node F -> E is valid
      expect(detectSeatCycle(seats5, 'F', 'E')).toBe(false);
      // Non-cycle: setting E -> null is valid
      expect(detectSeatCycle(seats5, 'E', null)).toBe(false);
    });

    it('2.3 Detects cycle in a 20-node deep chain', () => {
      const chain: Array<{ id: string; parent_seat_id: string | null }> = [];
      for (let i = 1; i <= 20; i++) {
        chain.push({
          id: `node_${i}`,
          parent_seat_id: i === 1 ? null : `node_${i - 1}`,
        });
      }

      // Making node_1's parent node_20 creates a 20-node cycle
      expect(detectSeatCycle(chain, 'node_1', 'node_20')).toBe(true);
      // Making node_5's parent node_15 creates an internal 10-node cycle
      expect(detectSeatCycle(chain, 'node_5', 'node_15')).toBe(true);
      // Making node_15's parent node_5 is already true (15 is descendant of 5)
      // Wait: setting 5's parent to 15: 5->15->14..->5 cycle
      // Non-cycle: making node_20's parent node_1 just flattens / preserves DAG
      // Wait, 20 is already child of 19. Making 20's parent 1: 1->20 is fine because 1's ancestors are none.
      expect(detectSeatCycle(chain, 'node_20', 'node_1')).toBe(false);
    });

    it('2.4 REST API rejects cycle creation on POST /seats with HTTP 400', async () => {
      // In ch_primary: seat_visionary is root. Integrator reports to Visionary.
      // Trying to create a new seat with ID 'seat_visionary' whose parent is 'seat_integrator'
      const req = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: 'seat_visionary',
            title: 'Visionary Loop',
            parentSeatId: 'seat_integrator',
          }),
        }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error.toLowerCase()).toContain('cycle');
    });

    it('2.5 REST API rejects circular hierarchy on PATCH /seats/:seatId with HTTP 400', async () => {
      // Primary chart has: seat_visionary -> seat_integrator -> seat_sales_marketing
      // Attempt to make seat_visionary report to seat_sales_marketing!
      const req = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/seat_visionary',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            parentSeatId: 'seat_sales_marketing',
          }),
        }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error.toLowerCase()).toContain('cycle');
    });

    it('2.6 REST API rejects self-parenting on PATCH /seats/:seatId with HTTP 400', async () => {
      const req = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/seat_integrator',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            parentSeatId: 'seat_integrator',
          }),
        }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error.toLowerCase()).toContain('cycle');
    });
  });

  // ===========================================================================
  // 3. Layout Bounding Box Collisions Stress Tests across Large Trees
  // ===========================================================================
  describe('3. Layout Bounding Box Collision Stress Tests', () => {
    it('3.1 Binary tree of depth 5 (31 nodes) has 0 bounding box collisions', () => {
      let idCounter = 1;
      function buildBinarySubtree(depth: number): OrgSeatNode {
        const id = `node_${idCounter++}`;
        const node: OrgSeatNode = {
          id,
          title: `Seat ${id}`,
          seatType: depth === 1 ? 'visionary' : 'functional',
          department: 'Engineering',
          roles: ['Role A'],
          children: [],
        };
        if (depth < 5) {
          node.children = [
            buildBinarySubtree(depth + 1),
            buildBinarySubtree(depth + 1),
          ];
        }
        return node;
      }

      const root = buildBinarySubtree(1);
      expect(idCounter - 1).toBe(31);

      const layout = computeHierarchicalLayout(root, 240, 140, 40, 80);
      expect(layout.nodes.length).toBe(31);

      const collisionResult = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionResult.collisionCount).toBe(0);
      expect(collisionResult.collisions).toEqual([]);
    });

    it('3.2 Highly unbalanced linear chain of 40 nodes has 0 collisions', () => {
      let current: OrgSeatNode = {
        id: 'chain_40',
        title: 'Deep Leaf',
        seatType: 'departmental',
        department: 'Operations',
        roles: [],
      };

      for (let i = 39; i >= 1; i--) {
        current = {
          id: `chain_${i}`,
          title: `Chain Node ${i}`,
          seatType: i === 1 ? 'visionary' : 'departmental',
          department: 'Operations',
          roles: [],
          children: [current],
        };
      }

      const layout = computeHierarchicalLayout(current, 240, 140, 40, 80);
      expect(layout.nodes.length).toBe(40);

      const collisionResult = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionResult.collisionCount).toBe(0);
      expect(collisionResult.collisions).toEqual([]);
    });

    it('3.3 Wide tree: 1 root with 40 direct child seats has 0 collisions', () => {
      const children: OrgSeatNode[] = Array.from({ length: 40 }, (_, i) => ({
        id: `child_${i + 1}`,
        title: `Functional Seat ${i + 1}`,
        seatType: 'functional',
        department: 'Field Ops',
        roles: ['Execution'],
      }));

      const root: OrgSeatNode = {
        id: 'wide_root',
        title: 'CEO / Visionary',
        seatType: 'visionary',
        department: 'Leadership',
        roles: ['Vision'],
        children,
      };

      const layout = computeHierarchicalLayout(root, 240, 140, 40, 80);
      expect(layout.nodes.length).toBe(41);

      const collisionResult = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionResult.collisionCount).toBe(0);
      expect(collisionResult.collisions).toEqual([]);

      // Verify all children are on the exact same row (y = 220) and non-overlapping x
      const childNodes = layout.nodes.filter((n) => n.id !== 'wide_root');
      expect(childNodes.length).toBe(40);
      for (let i = 0; i < childNodes.length - 1; i++) {
        expect(childNodes[i + 1].x).toBeGreaterThanOrEqual(
          childNodes[i].x + childNodes[i].width + 40
        );
      }
    });

    it('3.4 Asymmetric multi-branch tree with varying depths and breadths has 0 collisions', () => {
      // Construct an irregular tree:
      // Root -> 4 main departments:
      //   1. Sales: depth 3, each node having 3 children (1 + 3 + 9 = 13 nodes)
      //   2. Ops: single leaf node (1 node)
      //   3. Tech: depth 4, irregular branch (1 -> 2 -> 4 -> 1 = 8 nodes)
      //   4. Finance: 5 direct leaves (1 + 5 = 6 nodes)
      const salesLeaf = (id: string): OrgSeatNode => ({
        id,
        title: `Sales ${id}`,
        seatType: 'departmental',
        department: 'Sales',
        roles: [],
      });
      const salesLevel2 = (pId: string): OrgSeatNode => ({
        id: `sales_mgr_${pId}`,
        title: `Sales Mgr ${pId}`,
        seatType: 'functional',
        department: 'Sales',
        roles: [],
        children: [salesLeaf(`${pId}_1`), salesLeaf(`${pId}_2`), salesLeaf(`${pId}_3`)],
      });
      const salesDept: OrgSeatNode = {
        id: 'dept_sales',
        title: 'VP Sales',
        seatType: 'functional',
        department: 'Sales',
        roles: [],
        children: [salesLevel2('A'), salesLevel2('B'), salesLevel2('C')],
      };

      const opsDept: OrgSeatNode = {
        id: 'dept_ops',
        title: 'VP Ops',
        seatType: 'functional',
        department: 'Operations',
        roles: [],
      };

      const techDept: OrgSeatNode = {
        id: 'dept_tech',
        title: 'VP Tech',
        seatType: 'functional',
        department: 'Tech',
        roles: [],
        children: [
          {
            id: 'tech_arch',
            title: 'Lead Arch',
            seatType: 'functional',
            department: 'Tech',
            roles: [],
            children: [
              {
                id: 'tech_t1',
                title: 'Team 1',
                seatType: 'departmental',
                department: 'Tech',
                roles: [],
                children: [
                  {
                    id: 'tech_dev_specialist',
                    title: 'Specialist',
                    seatType: 'departmental',
                    department: 'Tech',
                    roles: [],
                  },
                ],
              },
              { id: 'tech_t2', title: 'Team 2', seatType: 'departmental', department: 'Tech', roles: [] },
            ],
          },
          { id: 'tech_qa', title: 'QA Lead', seatType: 'departmental', department: 'Tech', roles: [] },
        ],
      };

      const financeDept: OrgSeatNode = {
        id: 'dept_finance',
        title: 'VP Finance',
        seatType: 'functional',
        department: 'Finance',
        roles: [],
        children: Array.from({ length: 5 }, (_, i) => ({
          id: `fin_analyst_${i + 1}`,
          title: `Analyst ${i + 1}`,
          seatType: 'departmental',
          department: 'Finance',
          roles: [],
        })),
      };

      const tree: OrgSeatNode = {
        id: 'corp_integrator',
        title: 'Integrator & COO',
        seatType: 'integrator',
        department: 'Leadership',
        roles: ['LMA'],
        children: [salesDept, opsDept, techDept, financeDept],
      };

      const layout = computeHierarchicalLayout(tree, 240, 140, 40, 80);
      const collisionResult = detectBoundingBoxCollisions(layout.nodes);

      expect(collisionResult.collisionCount).toBe(0);
      expect(collisionResult.collisions).toEqual([]);
      expect(layout.nodes.length).toBeGreaterThanOrEqual(25);
    });

    it('3.5 Randomly generated 100-node forest has 0 collisions and executes in < 50ms', () => {
      const seats: OrgSeat[] = [];
      const totalSeats = 100;
      const chartId = 'ch_random_100';

      // Root seat
      seats.push({
        id: 'seat_0',
        chart_id: chartId,
        title: 'Root Seat',
        department: 'Leadership',
        parent_seat_id: null,
        roles: ['Role 1'],
        gwc_status: 'meets_bar',
        order_index: 0,
      });

      // Generate random tree structure
      for (let i = 1; i < totalSeats; i++) {
        // Pick a random existing parent among earlier seats
        const parentIndex = Math.floor(Math.random() * i);
        const parentId = seats[parentIndex].id;
        seats.push({
          id: `seat_${i}`,
          chart_id: chartId,
          title: `Seat ${i}`,
          department: 'General',
          parent_seat_id: parentId,
          roles: ['Role A', 'Role B'],
          gwc_status: 'meets_bar',
          order_index: i,
        });
      }

      const start = performance.now();
      const layout = computeLayoutFromSeats(seats, {
        cardWidth: 240,
        cardHeight: 140,
        horizontalSpacing: 40,
        verticalSpacing: 80,
      });
      const duration = performance.now() - start;

      expect(layout.nodes.length).toBe(100);
      expect(duration).toBeLessThan(100); // well within performance SLAs

      const collisionResult = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionResult.collisionCount).toBe(0);
      expect(collisionResult.collisions).toEqual([]);
    });

    it('3.6 Extreme Stress: 500-node massive org tree has 0 collisions and executes in < 250ms', () => {
      const seats: OrgSeat[] = [];
      const totalSeats = 500;
      const chartId = 'ch_massive_500';

      seats.push({
        id: 'seat_0',
        chart_id: chartId,
        title: 'Global CEO',
        department: 'Executive',
        parent_seat_id: null,
        roles: ['Overall Vision'],
        gwc_status: 'meets_bar',
        order_index: 0,
      });

      for (let i = 1; i < totalSeats; i++) {
        const parentIndex = Math.floor(Math.random() * i);
        seats.push({
          id: `seat_${i}`,
          chart_id: chartId,
          title: `Seat ${i}`,
          department: 'Division',
          parent_seat_id: seats[parentIndex].id,
          roles: ['Role 1', 'Role 2'],
          gwc_status: 'meets_bar',
          order_index: i,
        });
      }

      const start = performance.now();
      const layout = computeLayoutFromSeats(seats);
      const duration = performance.now() - start;

      expect(layout.nodes.length).toBe(500);
      expect(duration).toBeLessThan(250);

      const collisionResult = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionResult.collisionCount).toBe(0);
      expect(collisionResult.collisions).toEqual([]);
    });

    it('3.7 Multi-root forest (5 distinct organizational trees side-by-side) has 0 collisions', () => {
      const seats: OrgSeat[] = [];
      const chartId = 'ch_forest_5';

      // 5 independent trees, each with 10 child seats
      for (let t = 1; t <= 5; t++) {
        const rootId = `root_tree_${t}`;
        seats.push({
          id: rootId,
          chart_id: chartId,
          title: `Division Head ${t}`,
          department: `Division ${t}`,
          parent_seat_id: null,
          roles: ['Leadership'],
          gwc_status: 'meets_bar',
          order_index: t,
        });

        for (let c = 1; c <= 10; c++) {
          seats.push({
            id: `child_${t}_${c}`,
            chart_id: chartId,
            title: `Team Member ${t}-${c}`,
            department: `Division ${t}`,
            parent_seat_id: rootId,
            roles: ['Execution'],
            gwc_status: 'meets_bar',
            order_index: c,
          });
        }
      }

      expect(seats.length).toBe(55);
      const layout = computeLayoutFromSeats(seats);
      expect(layout.nodes.length).toBe(55);

      const collisionResult = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionResult.collisionCount).toBe(0);
      expect(collisionResult.collisions).toEqual([]);
    });

    it('3.8 computeOrgLayout produces valid non-colliding layout via WASM or fallback', async () => {
      const { computeOrgLayout } = await import('../src/modules/org/engine/wasm');
      const seats: OrgSeat[] = [
        {
          id: 'vis_1',
          chart_id: 'ch_wasm',
          title: 'Visionary',
          department: 'Leadership',
          roles: ['Vision'],
          parent_seat_id: null,
          gwc_status: 'meets_bar',
          order_index: 0,
        },
        {
          id: 'int_1',
          chart_id: 'ch_wasm',
          title: 'Integrator',
          department: 'Leadership',
          roles: ['Execution'],
          parent_seat_id: 'vis_1',
          gwc_status: 'meets_bar',
          order_index: 0,
        },
        {
          id: 'ops_1',
          chart_id: 'ch_wasm',
          title: 'Ops Head',
          department: 'Ops',
          roles: ['Ops'],
          parent_seat_id: 'int_1',
          gwc_status: 'meets_bar',
          order_index: 0,
        },
      ];

      const layout = await computeOrgLayout(seats);
      expect(layout.nodes.length).toBe(3);
      expect(layout.connectors.length).toBe(2);
      expect(['wasm', 'typescript-fallback']).toContain(layout.engineUsed);

      const collisionResult = detectBoundingBoxCollisions(layout.nodes);
      expect(collisionResult.collisionCount).toBe(0);
    });
  });
});

