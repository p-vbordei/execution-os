import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  OrgDbRepo,
  validateSeatRolesCount,
  type OrgChart,
  type OrgSeat,
  type OrgChartShare,
} from '../src/modules/org';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Challenger M4-Iteration 2 Empirical Stress Harness', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. Multi-Instance D1 Durability & Cold-Start Persistence
  // ===========================================================================
  describe('1. Multi-Instance D1 Durability & Cross-Instance Propagation', () => {
    function createMockSqlD1() {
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

    it('1.1 Instance 1 seeds primary chart and 6 seats; Instance 2 immediately reads them', async () => {
      const db = createMockSqlD1();
      const repo1 = new OrgDbRepo(db);
      const repo2 = new OrgDbRepo(db);

      const primary1 = await repo1.getPrimaryChart('ws_multi_test_1');
      expect(primary1.chart.id).toBeDefined();
      expect(primary1.seats.length).toBe(6);

      const primary2 = await repo2.getPrimaryChart('ws_multi_test_1');
      expect(primary2.chart.id).toBe(primary1.chart.id);
      expect(primary2.seats.length).toBe(6);

      const directChart = await repo2.getChart(primary1.chart.id);
      expect(directChart).not.toBeNull();
      expect(directChart!.chart.id).toBe(primary1.chart.id);
      expect(directChart!.seats.length).toBe(6);
    });

    it('1.2 Instance 1 duplicates chart to draft; Instance 2 immediately reads cloned chart and seats', async () => {
      const db = createMockSqlD1();
      const repo1 = new OrgDbRepo(db);
      const repo2 = new OrgDbRepo(db);

      const primary = await repo1.getPrimaryChart('ws_multi_test_2');
      const cloned = await repo1.duplicateChart(primary.chart.id, 'Scenario 2028');

      expect(cloned.chart.id).not.toBe(primary.chart.id);
      expect(cloned.chart.chart_type).toBe('draft');
      expect(cloned.chart.is_primary).toBe(0);

      const readBy2 = await repo2.getChart(cloned.chart.id);
      expect(readBy2).not.toBeNull();
      expect(readBy2!.chart.id).toBe(cloned.chart.id);
      expect(readBy2!.chart.title).toBe('Scenario 2028');
      expect(readBy2!.chart.chart_type).toBe('draft');
      expect(readBy2!.seats.length).toBe(6);
    });

    it('1.3 Instance 1 publishes draft; Instance 2 reads newly promoted primary and demoted draft', async () => {
      const db = createMockSqlD1();
      const repo1 = new OrgDbRepo(db);
      const repo2 = new OrgDbRepo(db);

      const primary = await repo1.getPrimaryChart('ws_multi_test_3');
      const draft = await repo1.duplicateChart(primary.chart.id, 'Target Organization');

      await repo1.publishDraftChart(draft.chart.id);

      // Verify from repo2
      const newPrimary = await repo2.getPrimaryChart('ws_multi_test_3');
      expect(newPrimary.chart.id).toBe(draft.chart.id);
      expect(newPrimary.chart.is_primary).toBe(1);
      expect(newPrimary.chart.chart_type).toBe('primary');

      const oldPrimary = await repo2.getChart(primary.chart.id);
      expect(oldPrimary!.chart.is_primary).toBe(0);
      expect(oldPrimary!.chart.chart_type).toBe('draft');
    });

    it('1.4 Instance 1 shares chart with user; Instance 2 reads share permissions immediately', async () => {
      const db = createMockSqlD1();
      const repo1 = new OrgDbRepo(db);
      const repo2 = new OrgDbRepo(db);

      const primary = await repo1.getPrimaryChart('ws_multi_test_4');
      await repo1.shareChart(primary.chart.id, 'usr_collaborator', 'view');

      const shares2 = await repo2.getShares(primary.chart.id);
      expect(shares2.length).toBe(1);
      expect(shares2[0].user_id).toBe('usr_collaborator');
      expect(shares2[0].permission).toBe('view');

      // Update permission to edit
      await repo1.shareChart(primary.chart.id, 'usr_collaborator', 'edit');
      const updatedShares2 = await repo2.getShares(primary.chart.id);
      expect(updatedShares2.length).toBe(1);
      expect(updatedShares2[0].permission).toBe('edit');
    });

    it('1.5 Multi-instance durability with FakeD1Database (test harness binding)', async () => {
      const repoA = new OrgDbRepo(env.DB);
      const repoB = new OrgDbRepo(env.DB);

      const primaryA = await repoA.getPrimaryChart('ws_fake_multi');
      const seatA = await repoA.createSeat({
        chartId: primaryA.chart.id,
        title: 'VP of Platform',
        department: 'Engineering',
        roles: ['Core Platform', 'Reliability'],
      });

      const readB = await repoB.getChart(primaryA.chart.id);
      expect(readB).not.toBeNull();
      expect(readB!.seats.some((s) => s.id === seatA.id)).toBe(true);

      // Instance A shares chart
      await repoA.shareChart(primaryA.chart.id, 'usr_guest', 'view');
      const sharesB = await repoB.getShares(primaryA.chart.id);
      expect(sharesB.some((s) => s.user_id === 'usr_guest' && s.permission === 'view')).toBe(true);
    });
  });

  // ===========================================================================
  // 2. D1 Batch Atomic Operations
  // ===========================================================================
  describe('2. D1 db.batch() Atomic Transactions', () => {
    it('2.1 publishDraftChart invokes db.batch with exactly 2 statements', async () => {
      let batchCalls = 0;
      let batchStatementsCount = 0;
      let statementsSql: string[] = [];

      const mockDb: any = {
        prepare: (sql: string) => ({
          bind: (...args: any[]) => ({
            sql,
            args,
            run: async () => ({ success: true }),
            first: async () => {
              if (sql.includes('FROM org_charts WHERE id = ?')) {
                return {
                  id: 'ch_draft_target',
                  workspace_id: 'ws_batch_test',
                  title: 'Draft',
                  chart_type: 'draft',
                  is_primary: 0,
                };
              }
              return null;
            },
            all: async () => ({ results: [], success: true }),
          }),
        }),
        batch: async (stmts: any[]) => {
          batchCalls++;
          batchStatementsCount = stmts.length;
          statementsSql = stmts.map((s) => s.sql);
          return stmts.map(() => ({ success: true }));
        },
      };

      const repo = new OrgDbRepo(mockDb);
      await repo.publishDraftChart('ch_draft_target');

      expect(batchCalls).toBe(1);
      expect(batchStatementsCount).toBe(2);
      expect(statementsSql[0]).toContain('UPDATE org_charts SET is_primary = 0');
      expect(statementsSql[1]).toContain('UPDATE org_charts SET is_primary = 1');
    });

    it('2.2 deleteSeat invokes db.batch with exactly 2 statements (reparent + delete)', async () => {
      let batchCalls = 0;
      let batchStatementsCount = 0;
      let statementsSql: string[] = [];

      const mockDb: any = {
        prepare: (sql: string) => ({
          bind: (...args: any[]) => ({
            sql,
            args,
            run: async () => ({ success: true }),
            first: async () => {
              if (sql.includes('FROM org_charts WHERE id = ?')) {
                return {
                  id: 'ch_test_del_seat',
                  workspace_id: 'ws_batch_test',
                  title: 'Chart',
                  chart_type: 'primary',
                  is_primary: 1,
                };
              }
              return null;
            },
            all: async () => {
              if (sql.includes('FROM org_seats WHERE chart_id = ?')) {
                return {
                  results: [
                    { id: 'seat_grandparent', chart_id: 'ch_test_del_seat', title: 'Grandparent', parent_seat_id: null },
                    { id: 'seat_parent', chart_id: 'ch_test_del_seat', title: 'Parent', parent_seat_id: 'seat_grandparent' },
                    { id: 'seat_child', chart_id: 'ch_test_del_seat', title: 'Child', parent_seat_id: 'seat_parent' },
                  ],
                  success: true,
                };
              }
              return { results: [], success: true };
            },
          }),
        }),
        batch: async (stmts: any[]) => {
          batchCalls++;
          batchStatementsCount = stmts.length;
          statementsSql = stmts.map((s) => s.sql);
          return stmts.map(() => ({ success: true }));
        },
      };

      const repo = new OrgDbRepo(mockDb);
      const deleted = await repo.deleteSeat('ch_test_del_seat', 'seat_parent');
      expect(deleted).toBe(true);

      expect(batchCalls).toBe(1);
      expect(batchStatementsCount).toBe(2);
      expect(statementsSql[0]).toContain('UPDATE org_seats SET parent_seat_id = ?');
      expect(statementsSql[1]).toContain('DELETE FROM org_seats WHERE id = ?');
    });

    it('2.3 duplicateChart invokes db.batch with 1 chart insert + N seat inserts', async () => {
      let batchCalls = 0;
      let batchStatementsCount = 0;
      let statementsSql: string[] = [];

      const mockDb: any = {
        prepare: (sql: string) => ({
          bind: (...args: any[]) => ({
            sql,
            args,
            run: async () => ({ success: true }),
            first: async () => {
              if (sql.includes('FROM org_charts WHERE id = ?')) {
                return {
                  id: 'ch_source_dup',
                  workspace_id: 'ws_dup_batch',
                  title: 'Source Chart',
                  chart_type: 'primary',
                  is_primary: 1,
                };
              }
              return null;
            },
            all: async () => {
              if (sql.includes('FROM org_seats WHERE chart_id = ?')) {
                return {
                  results: [
                    { id: 's1', chart_id: 'ch_source_dup', title: 'S1', roles: '[]' },
                    { id: 's2', chart_id: 'ch_source_dup', title: 'S2', roles: '[]' },
                    { id: 's3', chart_id: 'ch_source_dup', title: 'S3', roles: '[]' },
                  ],
                  success: true,
                };
              }
              return { results: [], success: true };
            },
          }),
        }),
        batch: async (stmts: any[]) => {
          batchCalls++;
          batchStatementsCount = stmts.length;
          statementsSql = stmts.map((s) => s.sql);
          return stmts.map(() => ({ success: true }));
        },
      };

      const repo = new OrgDbRepo(mockDb);
      const res = await repo.duplicateChart('ch_source_dup', 'Cloned 3 Seats');

      expect(batchCalls).toBe(1);
      expect(batchStatementsCount).toBe(4); // 1 chart + 3 seats
      expect(statementsSql[0]).toContain('INSERT INTO org_charts');
      expect(statementsSql[1]).toContain('INSERT INTO org_seats');
      expect(statementsSql[2]).toContain('INSERT INTO org_seats');
      expect(statementsSql[3]).toContain('INSERT INTO org_seats');
      expect(res.seats.length).toBe(3);
    });

    it('2.4 deleteChart invokes db.batch with 3 statements (seats, shares, chart)', async () => {
      let batchCalls = 0;
      let batchStatementsCount = 0;
      let statementsSql: string[] = [];

      const mockDb: any = {
        prepare: (sql: string) => ({
          bind: (...args: any[]) => ({
            sql,
            args,
            run: async () => ({ success: true }),
            first: async () => {
              if (sql.includes('FROM org_charts WHERE id = ?')) {
                return {
                  id: 'ch_draft_to_delete',
                  workspace_id: 'ws_batch_test',
                  title: 'Draft to Delete',
                  chart_type: 'draft',
                  is_primary: 0,
                };
              }
              return null;
            },
            all: async () => ({ results: [], success: true }),
          }),
        }),
        batch: async (stmts: any[]) => {
          batchCalls++;
          batchStatementsCount = stmts.length;
          statementsSql = stmts.map((s) => s.sql);
          return stmts.map(() => ({ success: true }));
        },
      };

      const repo = new OrgDbRepo(mockDb);
      const deleted = await repo.deleteChart('ch_draft_to_delete');
      expect(deleted).toBe(true);

      expect(batchCalls).toBe(1);
      expect(batchStatementsCount).toBe(3);
      expect(statementsSql[0]).toContain('DELETE FROM org_seats WHERE chart_id = ?');
      expect(statementsSql[1]).toContain('DELETE FROM org_chart_shares WHERE chart_id = ?');
      expect(statementsSql[2]).toContain('DELETE FROM org_charts WHERE id = ?');
    });
  });

  // ===========================================================================
  // 3. Stringified Roles Injection (>5 items & malformed payloads)
  // ===========================================================================
  describe('3. Stringified Roles Injection Adversarial Stress Tests', () => {
    it('3.1 Domain validator validateSeatRolesCount rigorously tests stringified boundaries', () => {
      // Valid boundaries
      expect(validateSeatRolesCount('[]')).toBe(true);
      expect(validateSeatRolesCount('["R1"]')).toBe(true);
      expect(validateSeatRolesCount('["1","2","3","4","5"]')).toBe(true);

      // Violating boundaries (>5)
      expect(validateSeatRolesCount('["1","2","3","4","5","6"]')).toBe(false);
      expect(validateSeatRolesCount('["1","2","3","4","5","6","7","8"]')).toBe(false);

      // Malformed strings & non-array JSON
      expect(validateSeatRolesCount('{ invalid json')).toBe(false);
      expect(validateSeatRolesCount('null')).toBe(false);
      expect(validateSeatRolesCount('12345')).toBe(false);
      expect(validateSeatRolesCount('true')).toBe(false);
      expect(validateSeatRolesCount('{"role1":"a","role2":"b"}')).toBe(false);
      expect(validateSeatRolesCount(null)).toBe(false);
      expect(validateSeatRolesCount(12345)).toBe(false);
      expect(validateSeatRolesCount({})).toBe(false);
    });

    it('3.2 POST /seats rejects stringified > 5 roles payloads with HTTP 400 Bad Request', async () => {
      const payloads = [
        '["1","2","3","4","5","6"]',
        '["a","b","c","d","e","f","g"]',
        '{ invalid json',
        '{"title":"hacked"}',
        'null',
        '12345',
        'true',
      ];

      for (const rolesPayload of payloads) {
        const req = new Request(
          'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Adversarial Injection Seat',
              roles: rolesPayload,
            }),
          }
        );
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(400);
        const body = (await res.json()) as any;
        expect(body.error).toMatch(/at most 5 core roles/i);
      }
    });

    it('3.3 POST /seats accepts stringified <= 5 roles payloads with HTTP 201 Created', async () => {
      const validPayloads = [
        '[]',
        '["Single Focus"]',
        '["R1","R2","R3"]',
        '["R1","R2","R3","R4","R5"]',
      ];

      for (const rolesPayload of validPayloads) {
        const req = new Request(
          'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Valid Stringified Seat',
              roles: rolesPayload,
            }),
          }
        );
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(201);
        const body = (await res.json()) as any;
        const expectedCount = JSON.parse(rolesPayload).length;
        expect(body.seat.roles.length).toBe(expectedCount);
      }
    });

    it('3.4 PATCH /seats/:id rejects stringified > 5 roles payloads with HTTP 400 Bad Request', async () => {
      // First create a valid seat
      const createReq = new Request(
        'http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Base Seat for Patch',
            roles: ['Role A', 'Role B'],
          }),
        }
      );
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const seatId = (await createRes.json() as any).seat.id;

      // Attack PATCH with >5 stringified roles
      const patchReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/${seatId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roles: '["1","2","3","4","5","6"]',
          }),
        }
      );
      const patchRes = await app.fetch(patchReq as any, env);
      expect(patchRes.status).toBe(400);
      const body = (await patchRes.json()) as any;
      expect(body.error).toMatch(/at most 5 core roles/i);

      // Verify malformed stringified patch is also rejected
      const malformedReq = new Request(
        `http://localhost/api/workspaces/ws_main/org/charts/ch_primary/seats/${seatId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roles: '{ not valid json',
          }),
        }
      );
      const malformedRes = await app.fetch(malformedReq as any, env);
      expect(malformedRes.status).toBe(400);
    });

    it('3.5 Direct OrgDbRepo rejects stringified > 5 roles on createSeat and updateSeat', async () => {
      const repo = new OrgDbRepo(env.DB);
      const primary = await repo.getPrimaryChart('ws_direct_roles');

      await expect(
        repo.createSeat({
          chartId: primary.chart.id,
          title: 'Direct Bad Seat',
          roles: '["1","2","3","4","5","6"]',
        })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');

      await expect(
        repo.createSeat({
          chartId: primary.chart.id,
          title: 'Direct Malformed Seat',
          roles: '{ bad json',
        })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');

      const valid = await repo.createSeat({
        chartId: primary.chart.id,
        title: 'Direct Valid Seat',
        roles: '["R1","R2"]',
      });
      expect(valid.roles).toEqual(['R1', 'R2']);

      await expect(
        repo.updateSeat(primary.chart.id, valid.id, {
          roles: '["1","2","3","4","5","6"]',
        })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');
    });
  });

  // ===========================================================================
  // 4. Cross-Workspace Chart Mutation Attacks (HTTP 403 Forbidden)
  // ===========================================================================
  describe('4. Cross-Workspace Chart Isolation & Mutation Attacks', () => {
    let chartAId: string;
    let seatAId: string;

    beforeEach(async () => {
      // Create Chart in ws_tenant_alpha
      const createChartReq = new Request('http://localhost/api/workspaces/ws_tenant_alpha/org/charts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Tenant Alpha Confidential Chart',
          chartType: 'draft',
        }),
      });
      const createRes = await app.fetch(createChartReq as any, env);
      expect(createRes.status).toBe(201);
      const chartA = (await createRes.json() as any).chart;
      chartAId = chartA.id;

      // Add a seat under Chart A
      const createSeatReq = new Request(
        `http://localhost/api/workspaces/ws_tenant_alpha/org/charts/${chartAId}/seats`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Alpha Head of Finance',
            roles: ['P&L', 'Treasury'],
          }),
        }
      );
      const seatRes = await app.fetch(createSeatReq as any, env);
      expect(seatRes.status).toBe(201);
      seatAId = (await seatRes.json() as any).seat.id;
    });

    it('4.1 GET /charts/:id cross-workspace access is rejected with HTTP 403', async () => {
      const req = new Request(`http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}`);
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.2 PUT /charts/:id cross-workspace overwrite is rejected with HTTP 403', async () => {
      const req = new Request(`http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hijacked by Beta' }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.3 PATCH /charts/:id cross-workspace update is rejected with HTTP 403', async () => {
      const req = new Request(`http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Patched by Beta' }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.4 DELETE /charts/:id cross-workspace deletion is rejected with HTTP 403', async () => {
      const req = new Request(`http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}`, {
        method: 'DELETE',
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.5 POST /charts/:id/duplicate cross-workspace duplication is rejected with HTTP 403', async () => {
      const req = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/duplicate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newTitle: 'Stolen Alpha Chart' }),
        }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.6 POST /charts/:id/publish cross-workspace promotion is rejected with HTTP 403', async () => {
      const req = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/publish`,
        { method: 'POST' }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.7 POST /charts/:id/seats cross-workspace seat insertion is rejected with HTTP 403', async () => {
      const req = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/seats`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Infiltrator Seat',
            roles: ['Spying'],
          }),
        }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.8 PATCH /charts/:id/seats/:seatId cross-workspace seat modification is rejected with HTTP 403', async () => {
      const req = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/seats/${seatAId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Modified by Beta' }),
        }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.9 DELETE /charts/:id/seats/:seatId cross-workspace seat deletion is rejected with HTTP 403', async () => {
      const req = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/seats/${seatAId}`,
        { method: 'DELETE' }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.10 POST /charts/:id/layout cross-workspace layout recomputation is rejected with HTTP 403', async () => {
      const req = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/layout`,
        { method: 'POST' }
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.11 GET /charts/:id/export/svg cross-workspace SVG diagram export is rejected with HTTP 403', async () => {
      const req = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/export/svg`
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(403);
      const body = (await res.json()) as any;
      expect(body.error).toContain('does not belong to this workspace');
    });

    it('4.12 GET & POST /charts/:id/shares cross-workspace share operations are rejected with HTTP 403', async () => {
      // GET shares
      const getSharesReq = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/shares`
      );
      const getSharesRes = await app.fetch(getSharesReq as any, env);
      expect(getSharesRes.status).toBe(403);
      expect(((await getSharesRes.json()) as any).error).toContain('does not belong to this workspace');

      // POST share
      const postShareReq = new Request(
        `http://localhost/api/workspaces/ws_tenant_beta/org/charts/${chartAId}/shares`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: 'usr_beta_user', permission: 'edit' }),
        }
      );
      const postShareRes = await app.fetch(postShareReq as any, env);
      expect(postShareRes.status).toBe(403);
      expect(((await postShareRes.json()) as any).error).toContain('does not belong to this workspace');
    });

    it('4.13 Non-existent chart returns HTTP 404 Not Found (not 403)', async () => {
      const req = new Request(
        'http://localhost/api/workspaces/ws_tenant_beta/org/charts/ch_completely_nonexistent'
      );
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(404);
      const body = (await res.json()) as any;
      expect(body.error).toContain('Chart not found');
    });
  });
});
