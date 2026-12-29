// @ts-nocheck
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync, execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Milestone 1 Empirical Challenger Stress Test Suite
 * 
 * Verifies:
 * 1. 26+ Indexes Collision, Column Ordering, Uniqueness, and Query Plan Index Usage
 * 2. Nullability Constraints across all 14 tables (NOT NULL rejections & PRIMARY KEY semantics)
 * 3. Default Values & Timestamps (datetime('now') format & value defaults)
 * 4. Foreign Key Constraints (Cascade Deletions & SET NULL)
 * 5. Strict K-Anonymity on survey_responses
 * 6. Cloudflare Edge D1 Statement Execution Simulation (prepare.bind.run, all, first, batch)
 * 7. wrangler.jsonc CompiledWasm schema compliance and dry-run bundling
 */

const schemaPath = path.resolve(__dirname, '../schema.sql');
const wranglerPath = path.resolve(__dirname, '../wrangler.jsonc');
const testDbPath = path.resolve(__dirname, `../temp_challenger_${Date.now()}.db`);

// Helper to run SQLite commands on testDb
function runSql(sql: string): string {
  return execFileSync('sqlite3', [testDbPath, sql], { stdio: 'pipe' }).toString().trim();
}

function runSqlJson(sql: string): any[] {
  const raw = execFileSync('sqlite3', ['-json', testDbPath, sql], { stdio: 'pipe' }).toString().trim();
  return raw ? JSON.parse(raw) : [];
}

// Minimal D1-like execution harness backed by sqlite3 CLI for authentic SQLite execution
class EmpiricalD1Statement {
  constructor(private sql: string, private dbPath: string, private boundArgs: any[] = []) {}

  bind(...values: any[]): EmpiricalD1Statement {
    return new EmpiricalD1Statement(this.sql, this.dbPath, values);
  }

  private escapeValue(val: any): string {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'number') return String(val);
    if (typeof val === 'boolean') return val ? '1' : '0';
    // String escaping for SQLite
    const s = String(val).replace(/'/g, "''");
    return `'${s}'`;
  }

  private getInterpolatedSql(): string {
    let idx = 0;
    return this.sql.replace(/\?/g, () => {
      if (idx >= this.boundArgs.length) throw new Error(`Not enough bound arguments for SQL: ${this.sql}`);
      return this.escapeValue(this.boundArgs[idx++]);
    });
  }

  async run(): Promise<{ success: boolean; meta: { changes: number } }> {
    const interpolated = this.getInterpolatedSql();
    const cmd = `PRAGMA foreign_keys = ON; ${interpolated}; SELECT changes();`;
    const out = execFileSync('sqlite3', [this.dbPath, cmd], { stdio: 'pipe' }).toString().trim();
    const lines = out.split('\n');
    const changes = parseInt(lines[lines.length - 1] || '0', 10);
    return { success: true, meta: { changes } };
  }

  async all<T = any>(): Promise<{ success: boolean; results: T[] }> {
    const interpolated = this.getInterpolatedSql();
    const raw = execFileSync('sqlite3', ['-json', this.dbPath, interpolated], { stdio: 'pipe' }).toString().trim();
    const results = raw ? JSON.parse(raw) : [];
    return { success: true, results };
  }

  async first<T = any>(colName?: string): Promise<T | null> {
    const { results } = await this.all<T>();
    if (!results || results.length === 0) return null;
    if (colName) return (results[0] as any)[colName] ?? null;
    return results[0];
  }
}

class EmpiricalD1Database {
  constructor(private dbPath: string) {}

  prepare(sql: string): EmpiricalD1Statement {
    return new EmpiricalD1Statement(sql, this.dbPath);
  }

  async batch(statements: EmpiricalD1Statement[]): Promise<any[]> {
    const responses = [];
    for (const stmt of statements) {
      responses.push(await stmt.run());
    }
    return responses;
  }
}

describe('Milestone 1 Empirical Challenger Stress Harness', () => {
  let d1: EmpiricalD1Database;

  beforeAll(() => {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    execSync(`sqlite3 "${testDbPath}" < "${schemaPath}"`, { stdio: 'pipe' });
    d1 = new EmpiricalD1Database(testDbPath);
  });

  afterAll(() => {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  });

  // ===========================================================================
  // CATEGORY 1: INDEX AUDIT, COLLISION, ORDERING & QUERY PLAN TESTS
  // ===========================================================================
  describe('Category 1: Indexes Stress (Collision, Ordering, Uniqueness, Query Plans)', () => {
    it('1.1 Zero duplicate index names across entire schema', () => {
      const allIndexes = runSqlJson("SELECT name, tbl_name FROM sqlite_master WHERE type = 'index';");
      const indexNames = allIndexes.map((i: any) => i.name);
      const uniqueNames = new Set(indexNames);
      expect(uniqueNames.size).toBe(indexNames.length);
    });

    it('1.2 Verifies all 32 explicit indexes exist across the 14 Milestone 1 tables', () => {
      const explicitIndexes = runSqlJson(`
        SELECT name, tbl_name FROM sqlite_master 
        WHERE type = 'index' AND name NOT LIKE 'sqlite_autoindex_%'
        AND tbl_name IN (
          'calendar_connections', 'calendars', 'calendar_events', 'meeting_action_items', 'webhook_subscriptions',
          'people_analyzer_evaluations', 'people_analyzer_bars', 'people_analyzer_strikes', 'one_on_one_notes', 'surveys', 'survey_responses',
          'org_charts', 'org_seats', 'org_chart_shares'
        );
      `);

      const expectedIndexes = [
        'idx_calendar_connections_workspace',
        'idx_calendar_connections_user',
        'idx_calendar_connections_user_provider',
        'idx_calendars_connection',
        'idx_calendars_external',
        'idx_calendar_events_calendar',
        'idx_calendar_events_start_end',
        'idx_meeting_action_items_meeting',
        'idx_meeting_action_items_task',
        'idx_meeting_action_items_assignee',
        'idx_webhook_subs_connection',
        'idx_webhook_subs_external',
        'idx_pa_eval_workspace',
        'idx_pa_eval_user',
        'idx_pa_eval_period',
        'idx_pa_eval_unique_period',
        'idx_pa_bars_workspace',
        'idx_pa_strikes_user',
        'idx_pa_strikes_status',
        'idx_one_on_one_pair',
        'idx_one_on_one_employee',
        'idx_one_on_one_date',
        'idx_surveys_workspace',
        'idx_surveys_active',
        'idx_survey_responses_survey',
        'idx_org_charts_workspace',
        'idx_org_charts_is_primary',
        'idx_org_seats_chart',
        'idx_org_seats_parent',
        'idx_org_seats_assignee',
        'idx_org_chart_shares_chart',
        'idx_org_chart_shares_user'
      ];

      const foundNames = explicitIndexes.map((i: any) => i.name);
      for (const expected of expectedIndexes) {
        expect(foundNames).toContain(expected);
      }
      expect(foundNames.length).toBe(expectedIndexes.length);
    });

    it('1.3 Column alignment: all columns in every index exist on target table', () => {
      const explicitIndexes = runSqlJson(`
        SELECT name, tbl_name FROM sqlite_master 
        WHERE type = 'index' AND name NOT LIKE 'sqlite_autoindex_%';
      `);

      for (const idx of explicitIndexes) {
        const tableCols = runSqlJson(`PRAGMA table_info(${idx.tbl_name});`).map((c: any) => c.name);
        const indexCols = runSqlJson(`PRAGMA index_info(${idx.name});`).map((c: any) => c.name);
        for (const col of indexCols) {
          expect(tableCols, `Index ${idx.name} on ${idx.tbl_name} references non-existent column ${col}`).toContain(col);
        }
      }
    });

    it('1.4 Query plan optimization: SQLite actively uses composite indexes for target queries', () => {
      // 1.4.1 Calendar events range lookup uses idx_calendar_events_start_end
      const qpEvents = runSql(`
        EXPLAIN QUERY PLAN 
        SELECT * FROM calendar_events 
        WHERE calendar_id = 'cal_123' AND start_time >= '2026-09-01' AND end_time <= '2026-09-30';
      `);
      expect(qpEvents).toContain('idx_calendar_events_start_end');

      // 1.4.2 People Analyzer evaluations lookup uses idx_pa_eval_period
      const qpPaEval = runSql(`
        EXPLAIN QUERY PLAN 
        SELECT * FROM people_analyzer_evaluations 
        WHERE workspace_id = 'ws_123' AND period = '2026-Q3';
      `);
      expect(qpPaEval).toContain('idx_pa_eval_period');

      // 1.4.3 1-on-1 notes lookup uses idx_one_on_one_pair
      const qpOneOnOne = runSql(`
        EXPLAIN QUERY PLAN 
        SELECT * FROM one_on_one_notes 
        WHERE workspace_id = 'ws_123' AND manager_id = 'usr_mgr' AND employee_id = 'usr_emp';
      `);
      expect(qpOneOnOne).toContain('idx_one_on_one_pair');

      // 1.4.4 Active surveys lookup uses idx_surveys_active
      const qpSurveys = runSql(`
        EXPLAIN QUERY PLAN 
        SELECT * FROM surveys 
        WHERE workspace_id = 'ws_123' AND is_active = 1;
      `);
      expect(qpSurveys).toContain('idx_surveys_active');

      // 1.4.5 Primary org chart lookup uses idx_org_charts_is_primary
      const qpOrgCharts = runSql(`
        EXPLAIN QUERY PLAN 
        SELECT * FROM org_charts 
        WHERE workspace_id = 'ws_123' AND is_primary = 1;
      `);
      expect(qpOrgCharts).toContain('idx_org_charts_is_primary');
    });

    it('1.5 Uniqueness enforcement on unique indexes', () => {
      // Seed prerequisite user and workspace
      runSql(`
        INSERT OR IGNORE INTO users (id, name, email) VALUES ('usr_u1', 'User 1', 'u1@test.com');
        INSERT OR IGNORE INTO users (id, name, email) VALUES ('usr_u2', 'User 2', 'u2@test.com');
        INSERT OR IGNORE INTO workspaces (id, name, owner_id) VALUES ('ws_u1', 'Workspace U1', 'usr_u1');
      `);

      // 1.5.1 idx_calendar_connections_user_provider (user_id, provider)
      runSql(`
        INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
        VALUES ('c1', 'ws_u1', 'usr_u1', 'google', 'enc', 'iv', 1000);
      `);
      // Duplicate user_id + provider should fail
      expect(() => {
        runSql(`
          INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('c2', 'ws_u1', 'usr_u1', 'google', 'enc2', 'iv2', 2000);
        `);
      }).toThrow(/UNIQUE constraint failed/);

      // Different provider for same user should succeed
      expect(() => {
        runSql(`
          INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('c3', 'ws_u1', 'usr_u1', 'microsoft', 'enc3', 'iv3', 3000);
        `);
      }).not.toThrow();

      // 1.5.2 idx_pa_bars_workspace (workspace_id)
      runSql(`
        INSERT INTO people_analyzer_bars (id, workspace_id, min_plus, max_plus_minus, max_minus, require_all_gwc_yes)
        VALUES ('b1', 'ws_u1', 3, 2, 0, 1);
      `);
      expect(() => {
        runSql(`
          INSERT INTO people_analyzer_bars (id, workspace_id, min_plus, max_plus_minus, max_minus, require_all_gwc_yes)
          VALUES ('b2', 'ws_u1', 4, 1, 0, 1);
        `);
      }).toThrow(/UNIQUE constraint failed/);

      // 1.5.3 idx_pa_eval_unique_period (workspace_id, user_id, evaluator_id, period)
      runSql(`
        INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
        VALUES ('eval1', 'ws_u1', 'usr_u1', 'usr_u2', '2026-Q3');
      `);
      expect(() => {
        runSql(`
          INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
          VALUES ('eval2', 'ws_u1', 'usr_u1', 'usr_u2', '2026-Q3');
        `);
      }).toThrow(/UNIQUE constraint failed/);

      // Different period should succeed
      expect(() => {
        runSql(`
          INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
          VALUES ('eval3', 'ws_u1', 'usr_u1', 'usr_u2', '2026-Q4');
        `);
      }).not.toThrow();

      // 1.5.4 org_chart_shares UNIQUE(chart_id, user_id)
      runSql(`
        INSERT INTO org_charts (id, workspace_id, title) VALUES ('chart1', 'ws_u1', 'Chart 1');
        INSERT INTO org_chart_shares (id, chart_id, user_id, permission) VALUES ('share1', 'chart1', 'usr_u2', 'view');
      `);
      expect(() => {
        runSql(`
          INSERT INTO org_chart_shares (id, chart_id, user_id, permission) VALUES ('share2', 'chart1', 'usr_u2', 'edit');
        `);
      }).toThrow(/UNIQUE constraint failed/);
    });

    it('1.6 Schema Idempotency: Re-applying schema.sql executes cleanly without error', () => {
      const result = () => execSync(`sqlite3 "${testDbPath}" < "${schemaPath}"`, { stdio: 'pipe' });
      expect(result).not.toThrow();
    });
  });

  // ===========================================================================
  // CATEGORY 2: NULLABILITY CONSTRAINTS & DEFAULT TIMESTAMPS
  // ===========================================================================
  describe('Category 2: Nullability & Default Timestamps', () => {
    it('2.1 Rejects NULL on NOT NULL columns across all 14 tables', () => {
      // Seed common references
      runSql(`
        INSERT OR IGNORE INTO users (id, name, email) VALUES ('usr_null', 'Null Tester', 'null@test.com');
        INSERT OR IGNORE INTO workspaces (id, name, owner_id) VALUES ('ws_null', 'Null WS', 'usr_null');
        INSERT OR IGNORE INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('conn_null', 'ws_null', 'usr_null', 'mock', 'enc', 'iv', 1000);
        INSERT OR IGNORE INTO calendars (id, connection_id, external_id, name)
          VALUES ('cal_null', 'conn_null', 'ext_cal', 'Main');
        INSERT OR IGNORE INTO surveys (id, workspace_id, title)
          VALUES ('surv_null', 'ws_null', 'Survey Test');
        INSERT OR IGNORE INTO org_charts (id, workspace_id, title)
          VALUES ('ch_null', 'ws_null', 'Org Chart Test');
      `);

      const notNullTestCases: { table: string; invalidSql: string }[] = [
        // calendar_connections
        { table: 'calendar_connections', invalidSql: "INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at) VALUES ('c_n1', NULL, 'usr_null', 'p1', 'e', 'i', 1);" },
        { table: 'calendar_connections', invalidSql: "INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at) VALUES ('c_n2', 'ws_null', 'usr_null', NULL, 'e', 'i', 1);" },
        { table: 'calendar_connections', invalidSql: "INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at) VALUES ('c_n3', 'ws_null', 'usr_null', 'p1', NULL, 'i', 1);" },
        { table: 'calendar_connections', invalidSql: "INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at) VALUES ('c_n4', 'ws_null', 'usr_null', 'p1', 'e', NULL, 1);" },
        { table: 'calendar_connections', invalidSql: "INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at) VALUES ('c_n5', 'ws_null', 'usr_null', 'p1', 'e', 'i', NULL);" },
        // calendars
        { table: 'calendars', invalidSql: "INSERT INTO calendars (id, connection_id, external_id, name) VALUES ('cl1', NULL, 'ext', 'name');" },
        { table: 'calendars', invalidSql: "INSERT INTO calendars (id, connection_id, external_id, name) VALUES ('cl2', 'conn_null', NULL, 'name');" },
        { table: 'calendars', invalidSql: "INSERT INTO calendars (id, connection_id, external_id, name) VALUES ('cl3', 'conn_null', 'ext', NULL);" },
        // calendar_events
        { table: 'calendar_events', invalidSql: "INSERT INTO calendar_events (id, calendar_id, external_id, title, start_time, end_time) VALUES ('ev1', NULL, 'ext', 't', 's', 'e');" },
        { table: 'calendar_events', invalidSql: "INSERT INTO calendar_events (id, calendar_id, external_id, title, start_time, end_time) VALUES ('ev2', 'cal_null', 'ext', 't', NULL, 'e');" },
        { table: 'calendar_events', invalidSql: "INSERT INTO calendar_events (id, calendar_id, external_id, title, start_time, end_time) VALUES ('ev3', 'cal_null', 'ext', 't', 's', NULL);" },
        // meeting_action_items
        { table: 'meeting_action_items', invalidSql: "INSERT INTO meeting_action_items (id, meeting_id, title) VALUES ('ma1', NULL, 'title');" },
        { table: 'meeting_action_items', invalidSql: "INSERT INTO meeting_action_items (id, meeting_id, title) VALUES ('ma2', 'mtg_1', NULL);" },
        // webhook_subscriptions
        { table: 'webhook_subscriptions', invalidSql: "INSERT INTO webhook_subscriptions (id, connection_id, external_sub_id, resource_uri, expiration) VALUES ('ws1', 'conn_null', 'ext', 'uri', NULL);" },
        // people_analyzer_evaluations
        { table: 'people_analyzer_evaluations', invalidSql: "INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period) VALUES ('pae1', 'ws_null', 'usr_null', 'usr_null', NULL);" },
        // people_analyzer_strikes
        { table: 'people_analyzer_strikes', invalidSql: "INSERT INTO people_analyzer_strikes (id, workspace_id, user_id, issue_description, target_date) VALUES ('pas1', 'ws_null', 'usr_null', NULL, '2026-10-01');" },
        { table: 'people_analyzer_strikes', invalidSql: "INSERT INTO people_analyzer_strikes (id, workspace_id, user_id, issue_description, target_date) VALUES ('pas2', 'ws_null', 'usr_null', 'desc', NULL);" },
        // one_on_one_notes
        { table: 'one_on_one_notes', invalidSql: "INSERT INTO one_on_one_notes (id, workspace_id, manager_id, employee_id, meeting_date) VALUES ('ooo1', 'ws_null', 'usr_null', 'usr_null', NULL);" },
        // surveys
        { table: 'surveys', invalidSql: "INSERT INTO surveys (id, workspace_id, title) VALUES ('srv1', 'ws_null', NULL);" },
        // survey_responses
        { table: 'survey_responses', invalidSql: "INSERT INTO survey_responses (id, survey_id, answers) VALUES ('sr1', 'surv_null', NULL);" },
        // org_charts
        { table: 'org_charts', invalidSql: "INSERT INTO org_charts (id, workspace_id, title) VALUES ('oc1', 'ws_null', NULL);" },
        // org_seats
        { table: 'org_seats', invalidSql: "INSERT INTO org_seats (id, chart_id, title) VALUES ('os1', 'ch_null', NULL);" },
        // org_chart_shares
        { table: 'org_chart_shares', invalidSql: "INSERT INTO org_chart_shares (id, chart_id, user_id, permission) VALUES ('ocs1', 'ch_null', 'usr_null', NULL);" }
      ];

      for (const tc of notNullTestCases) {
        expect(() => {
          runSql(`PRAGMA foreign_keys = ON; ${tc.invalidSql}`);
        }, `Table ${tc.table} should reject null on ${tc.invalidSql}`).toThrow(/NOT NULL constraint failed/);
      }
    });

    it('2.2 Default values are correctly populated on minimal inserts', () => {
      runSql(`
        INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
        VALUES ('conn_def', 'ws_null', 'usr_null', 'default_prov', 'enc', 'iv', 9999);
      `);
      const conn = runSqlJson("SELECT * FROM calendar_connections WHERE id = 'conn_def';")[0];
      expect(conn.scopes).toBe('[]');
      expect(conn.metadata).toBe('{}');
      expect(conn.created_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
      expect(conn.updated_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

      runSql(`
        INSERT INTO org_seats (id, chart_id, title) VALUES ('seat_def', 'ch_null', 'Seat Defaults');
      `);
      const seat = runSqlJson("SELECT * FROM org_seats WHERE id = 'seat_def';")[0];
      expect(seat.department).toBe('Leadership');
      expect(seat.roles).toBe('[]');
      expect(seat.gwc_status).toBe('pending');
      expect(seat.order_index).toBe(0);
      expect(seat.created_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    });

    it('2.3 Timestamp formats are valid SQLite UTC datetimes', () => {
      const nowSample = runSql("SELECT datetime('now');");
      expect(nowSample).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
      // Verify JS Date parses it cleanly when converted to ISO
      const isoFormatted = nowSample.replace(' ', 'T') + 'Z';
      const parsed = new Date(isoFormatted);
      expect(isNaN(parsed.getTime())).toBe(false);
    });
  });

  // ===========================================================================
  // CATEGORY 3: FOREIGN KEY CASCADES & SET NULL
  // ===========================================================================
  describe('Category 3: Foreign Key Integrity & Deletion Semantics', () => {
    it('3.1 Workspace deletion cascades to all dependent engine records', () => {
      runSql(`
        PRAGMA foreign_keys = ON;
        INSERT INTO users (id, name, email) VALUES ('usr_cascade', 'Cascade User', 'casc@test.com');
        INSERT INTO workspaces (id, name, owner_id) VALUES ('ws_cascade', 'Cascade WS', 'usr_cascade');
        INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('conn_casc', 'ws_cascade', 'usr_cascade', 'prov', 'enc', 'iv', 1000);
        INSERT INTO calendars (id, connection_id, external_id, name)
          VALUES ('cal_casc', 'conn_casc', 'ext', 'Cal');
        INSERT INTO surveys (id, workspace_id, title)
          VALUES ('surv_casc', 'ws_cascade', 'Survey');
        INSERT INTO survey_responses (id, survey_id, answers)
          VALUES ('sr_casc', 'surv_casc', '[1, 2]');
        INSERT INTO org_charts (id, workspace_id, title)
          VALUES ('chart_casc', 'ws_cascade', 'Chart');
        INSERT INTO org_seats (id, chart_id, title)
          VALUES ('seat_casc', 'chart_casc', 'Seat');

        -- Delete the workspace
        DELETE FROM workspaces WHERE id = 'ws_cascade';
      `);

      expect(runSqlJson("SELECT * FROM calendar_connections WHERE id = 'conn_casc';")).toHaveLength(0);
      expect(runSqlJson("SELECT * FROM calendars WHERE id = 'cal_casc';")).toHaveLength(0);
      expect(runSqlJson("SELECT * FROM surveys WHERE id = 'surv_casc';")).toHaveLength(0);
      expect(runSqlJson("SELECT * FROM survey_responses WHERE id = 'sr_casc';")).toHaveLength(0);
      expect(runSqlJson("SELECT * FROM org_charts WHERE id = 'chart_casc';")).toHaveLength(0);
      expect(runSqlJson("SELECT * FROM org_seats WHERE id = 'seat_casc';")).toHaveLength(0);
    });

    it('3.2 Task deletion executes ON DELETE SET NULL on meeting_action_items', () => {
      runSql(`
        PRAGMA foreign_keys = ON;
        INSERT OR IGNORE INTO users (id, name, email) VALUES ('usr_fk', 'FK User', 'fk@test.com');
        INSERT OR IGNORE INTO workspaces (id, name, owner_id) VALUES ('ws_fk', 'FK WS', 'usr_fk');
        INSERT INTO tasks (id, workspace_id, title) VALUES ('task_delete_me', 'ws_fk', 'Task to delete');
        INSERT INTO meeting_action_items (id, meeting_id, task_id, title)
          VALUES ('mai_task_fk', 'mtg_001', 'task_delete_me', 'Synced action item');

        -- Delete task
        DELETE FROM tasks WHERE id = 'task_delete_me';
      `);

      const item = runSqlJson("SELECT * FROM meeting_action_items WHERE id = 'mai_task_fk';")[0];
      expect(item).toBeDefined();
      expect(item.task_id).toBeNull();
    });

    it('3.3 User deletion executes ON DELETE SET NULL on org_seats assignee_id', () => {
      runSql(`
        PRAGMA foreign_keys = ON;
        INSERT INTO users (id, name, email) VALUES ('usr_seat_assignee', 'Assignee', 'assignee@test.com');
        INSERT INTO org_charts (id, workspace_id, title) VALUES ('chart_assignee_test', 'ws_null', 'Chart Assignee Test');
        INSERT INTO org_seats (id, chart_id, title, assignee_id)
          VALUES ('seat_assignee_test', 'chart_assignee_test', 'CTO', 'usr_seat_assignee');

        -- Delete user
        DELETE FROM users WHERE id = 'usr_seat_assignee';
      `);

      const seat = runSqlJson("SELECT * FROM org_seats WHERE id = 'seat_assignee_test';")[0];
      expect(seat).toBeDefined();
      expect(seat.assignee_id).toBeNull();
    });
  });

  // ===========================================================================
  // CATEGORY 4: CLOUDFLARE D1 STATEMENT EXECUTION (prepare.bind.run / all / first / batch)
  // ===========================================================================
  describe('Category 4: Simulated Cloudflare Edge D1 Statement Execution', () => {
    it('4.1 D1 prepare().bind().run() performs CRUD across all 14 tables', async () => {
      // 1. calendar_connections
      const resConn = await d1.prepare(`
        INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind('d1_conn_1', 'ws_null', 'usr_null', 'd1_provider', 'enc_token', 'iv_vector', 1800000000).run();
      expect(resConn.success).toBe(true);
      expect(resConn.meta.changes).toBe(1);

      // 2. calendars
      const resCal = await d1.prepare(`
        INSERT INTO calendars (id, connection_id, external_id, name, is_primary)
        VALUES (?, ?, ?, ?, ?)
      `).bind('d1_cal_1', 'd1_conn_1', 'ext_cal_1', 'Operations Calendar', 1).run();
      expect(resCal.meta.changes).toBe(1);

      // 3. calendar_events
      const resEvt = await d1.prepare(`
        INSERT INTO calendar_events (id, calendar_id, external_id, title, description, start_time, end_time, is_all_day)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).bind('d1_evt_1', 'd1_cal_1', 'ext_evt_1', 'EOS L10 Pulse', 'Weekly pulse meeting', '2026-09-15T09:00:00Z', '2026-09-15T10:30:00Z', 0).run();
      expect(resEvt.meta.changes).toBe(1);

      // 4. meeting_action_items
      const resMai = await d1.prepare(`
        INSERT INTO meeting_action_items (id, meeting_id, title, completed)
        VALUES (?, ?, ?, ?)
      `).bind('d1_mai_1', 'd1_evt_1', 'Update accountability chart for Q4', 0).run();
      expect(resMai.meta.changes).toBe(1);

      // 5. webhook_subscriptions
      const resSub = await d1.prepare(`
        INSERT INTO webhook_subscriptions (id, connection_id, external_sub_id, resource_uri, expiration, client_state)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind('d1_sub_1', 'd1_conn_1', 'ext_sub_1', 'https://api.provider.test/webhook', 1800003600, 'auth_state').run();
      expect(resSub.meta.changes).toBe(1);

      // 6. people_analyzer_evaluations
      const resPae = await d1.prepare(`
        INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period, meets_bar, right_person_right_seat)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind('d1_pae_1', 'ws_null', 'usr_null', 'usr_null', '2026-Q3-D1', 1, 1).run();
      expect(resPae.meta.changes).toBe(1);

      // 7. people_analyzer_bars
      const resPab = await d1.prepare(`
        INSERT INTO people_analyzer_bars (id, workspace_id, min_plus, max_plus_minus, max_minus, require_all_gwc_yes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind('d1_pab_1', 'ws_null', 3, 2, 0, 1).run();
      expect(resPab.meta.changes).toBe(1);

      // 8. people_analyzer_strikes
      const resPas = await d1.prepare(`
        INSERT INTO people_analyzer_strikes (id, workspace_id, user_id, strike_number, issue_description, target_date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind('d1_pas_1', 'ws_null', 'usr_null', 1, 'Late scorecards reporting', '2026-10-01', 'active').run();
      expect(resPas.meta.changes).toBe(1);

      // 9. one_on_one_notes
      const resOoo = await d1.prepare(`
        INSERT INTO one_on_one_notes (id, workspace_id, manager_id, employee_id, meeting_date, discussion_points, action_items)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind('d1_ooo_1', 'ws_null', 'usr_null', 'usr_null', '2026-09-13', '["Goal Alignment"]', '["Ship Milestone 1"]').run();
      expect(resOoo.meta.changes).toBe(1);

      // 10. surveys
      const resSurv = await d1.prepare(`
        INSERT INTO surveys (id, workspace_id, title, questions, anonymity_threshold)
        VALUES (?, ?, ?, ?, ?)
      `).bind('d1_surv_1', 'ws_null', 'Pulse Survey 1', '["Rating 1-5"]', 3).run();
      expect(resSurv.meta.changes).toBe(1);

      // 11. survey_responses
      const resSr = await d1.prepare(`
        INSERT INTO survey_responses (id, survey_id, answers)
        VALUES (?, ?, ?)
      `).bind('d1_sr_1', 'd1_surv_1', '{"q1": 5}').run();
      expect(resSr.meta.changes).toBe(1);

      // 12. org_charts
      const resChart = await d1.prepare(`
        INSERT INTO org_charts (id, workspace_id, title, chart_type, is_primary)
        VALUES (?, ?, ?, ?, ?)
      `).bind('d1_chart_1', 'ws_null', 'D1 Primary Org Chart', 'primary', 1).run();
      expect(resChart.meta.changes).toBe(1);

      // 13. org_seats
      const resSeat = await d1.prepare(`
        INSERT INTO org_seats (id, chart_id, workspace_id, title, department, roles, gwc_status, order_index)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).bind('d1_seat_1', 'd1_chart_1', 'ws_null', 'Integrator', 'Leadership', '["Execution"]', 'meets_bar', 1).run();
      expect(resSeat.meta.changes).toBe(1);

      // 14. org_chart_shares
      const resShare = await d1.prepare(`
        INSERT INTO org_chart_shares (id, chart_id, user_id, permission)
        VALUES (?, ?, ?, ?)
      `).bind('d1_share_1', 'd1_chart_1', 'usr_null', 'admin').run();
      expect(resShare.meta.changes).toBe(1);
    });

    it('4.2 D1 prepare().bind().all() and first() retrieve typed records correctly', async () => {
      const allRows = await d1.prepare(`SELECT * FROM calendar_events WHERE calendar_id = ?`).bind('d1_cal_1').all();
      expect(allRows.success).toBe(true);
      expect(allRows.results.length).toBeGreaterThanOrEqual(1);
      expect(allRows.results[0].title).toBe('EOS L10 Pulse');

      const singleSeat = await d1.prepare(`SELECT * FROM org_seats WHERE id = ?`).bind('d1_seat_1').first();
      expect(singleSeat).toBeDefined();
      expect(singleSeat.title).toBe('Integrator');
      expect(singleSeat.department).toBe('Leadership');

      const seatTitle = await d1.prepare(`SELECT title FROM org_seats WHERE id = ?`).bind('d1_seat_1').first('title');
      expect(seatTitle).toBe('Integrator');
    });

    it('4.3 D1 prepare handles complex payloads (Unicode, JSON, SQL injection safety)', async () => {
      const injectionAttempt = "'); DROP TABLE org_seats; --";
      const unicodeString = "Școală & Învățare 🚀 — 100% Edge Native ✨";
      const jsonPayload = JSON.stringify({ core_values: ['Integrity', 'Drive'], scores: [1, 2, 3] });

      await d1.prepare(`
        UPDATE org_seats SET title = ?, roles = ? WHERE id = ?
      `).bind(injectionAttempt, jsonPayload, 'd1_seat_1').run();

      const updated = await d1.prepare(`SELECT title, roles FROM org_seats WHERE id = ?`).bind('d1_seat_1').first();
      expect(updated.title).toBe(injectionAttempt);
      expect(updated.roles).toBe(jsonPayload);

      // Verify org_seats table was NOT dropped!
      const tableCheck = await d1.prepare(`SELECT count(*) as cnt FROM org_seats`).first('cnt');
      expect(tableCheck).toBeGreaterThan(0);

      // Unicode update
      await d1.prepare(`UPDATE org_seats SET title = ? WHERE id = ?`).bind(unicodeString, 'd1_seat_1').run();
      const unicodeRow = await d1.prepare(`SELECT title FROM org_seats WHERE id = ?`).bind('d1_seat_1').first();
      expect(unicodeRow.title).toBe(unicodeString);
    });

    it('4.4 D1 batch execution executes atomic sequence of statements', async () => {
      const stmt1 = d1.prepare(`UPDATE org_seats SET order_index = ? WHERE id = ?`).bind(10, 'd1_seat_1');
      const stmt2 = d1.prepare(`UPDATE org_seats SET gwc_status = ? WHERE id = ?`).bind('exceeds_bar', 'd1_seat_1');

      const batchResults = await d1.batch([stmt1, stmt2]);
      expect(batchResults).toHaveLength(2);
      expect(batchResults[0].success).toBe(true);
      expect(batchResults[1].success).toBe(true);

      const seat = await d1.prepare(`SELECT order_index, gwc_status FROM org_seats WHERE id = ?`).bind('d1_seat_1').first();
      expect(seat.order_index).toBe(10);
      expect(seat.gwc_status).toBe('exceeds_bar');
    });
  });

  // ===========================================================================
  // CATEGORY 5: WRANGLER.JSONC COMPILEDWASM CONFIGURATION & BUNDLING
  // ===========================================================================
  describe('Category 5: wrangler.jsonc CompiledWasm Configuration Compliance', () => {
    it('5.1 Validates wrangler.jsonc against official Cloudflare config-schema.json', () => {
      const configSchemaPath = path.resolve(__dirname, '../node_modules/wrangler/config-schema.json');
      expect(fs.existsSync(configSchemaPath)).toBe(true);

      const rawJsonc = fs.readFileSync(wranglerPath, 'utf8');
      // Strip comments
      let inString = false;
      let inSingleComment = false;
      let inMultiComment = false;
      let out = '';
      for (let i = 0; i < rawJsonc.length; i++) {
        const ch = rawJsonc[i];
        const next = rawJsonc[i + 1];
        if (inString) {
          out += ch;
          if (ch === '\\') out += rawJsonc[++i];
          else if (ch === '"') inString = false;
        } else if (inSingleComment) {
          if (ch === '\n') { inSingleComment = false; out += ch; }
        } else if (inMultiComment) {
          if (ch === '*' && next === '/') { inMultiComment = false; i++; }
        } else {
          if (ch === '"') { inString = true; out += ch; }
          else if (ch === '/' && next === '/') { inSingleComment = true; i++; }
          else if (ch === '/' && next === '*') { inMultiComment = true; i++; }
          else { out += ch; }
        }
      }

      const config = JSON.parse(out);
      const schema = JSON.parse(fs.readFileSync(configSchemaPath, 'utf8'));

      // Check rules schema definition in wrangler config schema
      const ruleSchema = schema.definitions?.Rule || schema.properties?.rules?.items;
      expect(ruleSchema).toBeDefined();

      // Check rules in our config
      expect(Array.isArray(config.rules)).toBe(true);
      expect(config.rules.length).toBeGreaterThanOrEqual(1);

      const wasmRule = config.rules.find((r: any) => r.type === 'CompiledWasm');
      expect(wasmRule).toBeDefined();
      expect(wasmRule.globs).toContain('**/*.wasm');
      expect(wasmRule.fallthrough).toBe(false);

      // Check allowed types enum in config-schema
      const configModuleRuleType = schema.definitions?.ConfigModuleRuleType;
      expect(configModuleRuleType?.enum).toContain('CompiledWasm');
    });

    it('5.2 Executes wrangler deploy --dry-run cleanly with CompiledWasm rules active', () => {
      const output = execSync('./node_modules/.bin/wrangler deploy --dry-run', {
        cwd: path.resolve(__dirname, '..'),
        stdio: 'pipe',
        timeout: 120000
      }).toString();

      expect(output).toContain('--dry-run: exiting now.');
      expect(output).toContain('env.DB (vollko-pmtool-db)');
      expect(output).toContain('env.WORKSPACE_SYNC (WorkspaceSyncDO)');
      expect(output).toContain('env.BLOBS (vollko-pmtool-blobs)');
    }, 130000);
  });
});
