// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as Y from 'yjs';
import { DbRepo } from '../src/db/repo';
import { D1FeedbackRepo } from '../src/modules/feedback/db/repository';
import { WorkspaceSyncDO } from '../src/do/WorkspaceSyncDO';
import { FakeDurableObjectStorage } from '../fakes/fake-do';
import type { Env } from '../src/types';

// Helper for Base64 encoding/decoding Yjs updates in tests
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Authentic SQLite3 execution harness adhering to Cloudflare D1 semantics
class SqliteD1Statement {
  constructor(private sql: string, private dbPath: string, private boundArgs: any[] = []) {}

  bind(...values: any[]): SqliteD1Statement {
    return new SqliteD1Statement(this.sql, this.dbPath, values);
  }

  private escapeValue(val: any): string {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'number') return String(val);
    if (typeof val === 'boolean') return val ? '1' : '0';
    const s = String(val).replace(/'/g, "''");
    return `'${s}'`;
  }

  private getInterpolatedSql(): string {
    let idx = 0;
    return this.sql.replace(/\?/g, () => {
      if (idx >= this.boundArgs.length) throw new Error(`Not enough bound args for SQL: ${this.sql}`);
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
    const raw = execFileSync('sqlite3', ['-json', this.dbPath, `PRAGMA foreign_keys = ON; ${interpolated}`], { stdio: 'pipe' }).toString().trim();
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

class SqliteD1Database {
  constructor(private dbPath: string) {}

  prepare(sql: string): SqliteD1Statement {
    return new SqliteD1Statement(sql, this.dbPath);
  }

  async batch(statements: SqliteD1Statement[]): Promise<any[]> {
    const responses = [];
    for (const stmt of statements) {
      responses.push(await stmt.run());
    }
    return responses;
  }

  async exec(sql: string): Promise<void> {
    execFileSync('sqlite3', [this.dbPath, sql], { stdio: 'pipe' });
  }
}

// Mock WebSocket for WorkspaceSyncDO unit tests
class MockDOWebSocket {
  sent: string[] = [];
  readyState = 1;
  private attachment: any = null;

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
  }

  serializeAttachment(att: any) {
    this.attachment = att;
  }

  deserializeAttachment() {
    return this.attachment;
  }
}

describe('Milestone 2 Regression Suite: Storage, D1 Schemas & Concurrency (F08 - F13)', () => {
  let dbPath: string;
  let d1: SqliteD1Database;
  let schemaPath: string;

  beforeEach(async () => {
    schemaPath = path.resolve(__dirname, '../schema.sql');
    dbPath = path.resolve(__dirname, `../temp_m2_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.db`);
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    execSync(`sqlite3 "${dbPath}" < "${schemaPath}"`, { stdio: 'pipe' });
    d1 = new SqliteD1Database(dbPath);

    // Seed baseline entities so foreign keys are satisfied
    await d1.prepare(`INSERT INTO users (id, name, email) VALUES ('usr_founder_vollko', 'Vlad', 'founder@vollko.example'), ('usr_cofounder_vollko', 'Alice', 'cofounder@vollko.example')`).run();
    await d1.prepare(`INSERT INTO workspaces (id, name, owner_id) VALUES ('ws_main', 'Main Workspace', 'usr_founder_vollko')`).run();
  });

  afterEach(() => {
    if (fs.existsSync(dbPath)) {
      try {
        fs.unlinkSync(dbPath);
      } catch {}
    }
  });

  // ===========================================================================
  // F08: Unauthorized Workspace Data Wipe & Incomplete Cascade in deleteWorkspace
  // ===========================================================================
  describe('F08: Unauthorized Workspace Data Wipe & Incomplete Cascade', () => {
    it('rejects deletion when caller is not the workspace owner without deleting any child data', async () => {
      const repo = new DbRepo(d1 as any);
      const wsId = 'ws_f08_test';
      const ownerId = 'usr_legit_owner';
      const attackerId = 'usr_malicious_actor';

      // 1. Create legit users and workspace
      await d1.prepare(`INSERT INTO users (id, name, email) VALUES (?, 'Legit Owner', 'legit@test.com'), (?, 'Attacker', 'attacker@test.com')`).bind(ownerId, attackerId).run();
      await d1.prepare(`INSERT INTO workspaces (id, name, owner_id, is_team, is_public) VALUES (?, 'Legit WS', ?, 1, 0)`).bind(wsId, ownerId).run();
      await d1.prepare(`INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'owner')`).bind(wsId, ownerId).run();

      // 2. Populate dependent child data
      await d1.prepare(`INSERT INTO tasks (id, workspace_id, title) VALUES ('tsk_1', ?, 'Critical Task')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO task_comments (id, workspace_id, task_id, user_name, content) VALUES ('com_1', ?, 'tsk_1', 'Alice', 'Sensitive note')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO docs_meta (id, workspace_id, title) VALUES ('doc_1', ?, 'Blueprint')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO workspace_meetings (id, workspace_id, title, data) VALUES ('mtg_1', ?, 'L10 Meeting', '{}')`).bind(wsId).run();

      // 3. Unauthorized attacker tries to delete the workspace
      const result = await repo.deleteWorkspace(wsId, attackerId);
      expect(result).toBe(false);

      // 4. VERIFY: Workspace row MUST still exist
      const wsCheck = await d1.prepare(`SELECT * FROM workspaces WHERE id = ?`).bind(wsId).first();
      expect(wsCheck).not.toBeNull();

      // 5. CRITICAL INVARIANT: NONE of the child records were wiped!
      const tasks = (await d1.prepare(`SELECT * FROM tasks WHERE workspace_id = ?`).bind(wsId).all()).results;
      expect(tasks.length).toBe(1);
      expect(tasks[0].id).toBe('tsk_1');

      const comments = (await d1.prepare(`SELECT * FROM task_comments WHERE workspace_id = ?`).bind(wsId).all()).results;
      expect(comments.length).toBe(1);

      const docs = (await d1.prepare(`SELECT * FROM docs_meta WHERE workspace_id = ?`).bind(wsId).all()).results;
      expect(docs.length).toBe(1);

      const meetings = (await d1.prepare(`SELECT * FROM workspace_meetings WHERE workspace_id = ?`).bind(wsId).all()).results;
      expect(meetings.length).toBe(1);
    });

    it('returns false when attempting to delete a nonexistent workspace', async () => {
      const repo = new DbRepo(d1 as any);
      const result = await repo.deleteWorkspace('nonexistent_ws_id', 'usr_founder_vollko');
      expect(result).toBe(false);
    });

    it('successfully deletes workspace and cleanly cascades to all dependent tables when caller is owner', async () => {
      const repo = new DbRepo(d1 as any);
      const wsId = 'ws_cascade_all';
      const ownerId = 'usr_authorized_owner';

      // 1. Create owner and related users first
      await d1.prepare(`INSERT INTO users (id, name, email) VALUES (?, 'Owner', 'owner@test.com'), ('usr_ev', 'Evaluator', 'ev@test.com'), ('usr_target', 'Target', 'target@test.com')`).bind(ownerId).run();
      await d1.prepare(`INSERT INTO workspaces (id, name, owner_id, is_team, is_public) VALUES (?, 'Cascade WS', ?, 1, 0)`).bind(wsId, ownerId).run();
      await d1.prepare(`INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'owner')`).bind(wsId, ownerId).run();

      // 2. Populate comprehensive dependent child entities
      await d1.prepare(`INSERT INTO tasks (id, workspace_id, title) VALUES ('tsk_c1', ?, 'Task')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO task_comments (id, workspace_id, task_id, user_name, content) VALUES ('com_c1', ?, 'tsk_c1', 'Vlad', 'Note')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO docs_meta (id, workspace_id, title) VALUES ('doc_c1', ?, 'Doc')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO blobs_meta (workspace_id, key, mime_type, size_bytes) VALUES (?, 'blob_k1', 'image/png', 512)`).bind(wsId).run();
      await d1.prepare(`INSERT INTO workspace_vision (workspace_id, team_id, data) VALUES (?, 'leadership', '{"coreValues":[]}')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO workspace_vision_history (id, workspace_id, team_id, version_name, data) VALUES ('vh_1', ?, 'leadership', 'v1', '{}')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO workspace_scorecards (workspace_id, team_id, data) VALUES (?, 'leadership', '{"measurables":[]}')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO workspace_rocks (workspace_id, team_id, data) VALUES (?, 'leadership', '{"rocks":[]}')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO workspace_meetings (id, workspace_id, title, data) VALUES ('mtg_c1', ?, 'Meeting', '{}')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO user_invites (token, email, workspace_id, expires_at) VALUES ('tok_inv_1', 'invitee@test.com', ?, datetime('now', '+1 day'))`).bind(wsId).run();
      await d1.prepare(`INSERT INTO meeting_action_items (id, meeting_id, title) VALUES ('mai_c1', 'mtg_c1', 'Action 1')`).run();
      await d1.prepare(`INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period) VALUES ('pae_c1', ?, 'usr_ev', 'usr_target', '2026-Q1')`).bind(wsId).run();
      await d1.prepare(`INSERT INTO people_analyzer_bars (id, workspace_id, min_plus, max_plus_minus, max_minus, require_all_gwc_yes) VALUES ('pab_c1', ?, 3, 2, 0, 1)`).bind(wsId).run();

      // 3. Authorized owner deletes workspace
      const deleted = await repo.deleteWorkspace(wsId, ownerId);
      expect(deleted).toBe(true);

      // 4. Verify all entities in all tables have been cleanly cascaded and wiped
      expect(await d1.prepare(`SELECT * FROM workspaces WHERE id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM workspace_members WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM tasks WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM task_comments WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM docs_meta WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM blobs_meta WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM workspace_vision WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM workspace_vision_history WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM workspace_scorecards WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM workspace_rocks WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM workspace_meetings WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM user_invites WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM meeting_action_items WHERE id = 'mai_c1'`).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM people_analyzer_evaluations WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
      expect(await d1.prepare(`SELECT * FROM people_analyzer_bars WHERE workspace_id = ?`).bind(wsId).first()).toBeNull();
    });
  });

  // ===========================================================================
  // F09: Missing Schema Tables in DDL (password_resets & meeting_action_items)
  // ===========================================================================
  describe('F09: Missing Schema Tables in DDL', () => {
    it('verifies password_resets exists in schema.sql with correct columns', async () => {
      // 1. Verify table exists in SQLite
      const tablesRaw = execFileSync('sqlite3', [dbPath, '.tables'], { stdio: 'pipe' }).toString();
      expect(tablesRaw).toContain('password_resets');

      // 2. Test minimal insert adhering to schema definition
      await d1.prepare(`
        INSERT INTO password_resets (token, user_id, expires_at, used_at)
        VALUES ('rst_test_token', 'usr_founder_vollko', datetime('now', '+15 minutes'), NULL)
      `).run();

      const record = await d1.prepare(`SELECT * FROM password_resets WHERE token = ?`).bind('rst_test_token').first<any>();
      expect(record).not.toBeNull();
      expect(record.token).toBe('rst_test_token');
      expect(record.user_id).toBe('usr_founder_vollko');
      expect(record.used_at).toBeNull();
    });

    it('verifies DbRepo.ensureSchema creates meeting_action_items table and indexes idempotently', async () => {
      // Create a fresh SQLite DB without pre-applying schema.sql
      const freshDbPath = path.resolve(__dirname, `../temp_fresh_${Date.now()}.db`);
      if (fs.existsSync(freshDbPath)) fs.unlinkSync(freshDbPath);
      const freshD1 = new SqliteD1Database(freshDbPath);
      const repo = new DbRepo(freshD1 as any);

      try {
        // Run ensureSchema with force = true on blank DB
        await repo.ensureSchema(true);

        // Verify meeting_action_items table exists
        const tables = execFileSync('sqlite3', [freshDbPath, '.tables'], { stdio: 'pipe' }).toString();
        expect(tables).toContain('meeting_action_items');

        // Verify indexes exist
        const indexes = (await freshD1.prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'meeting_action_items'`).all<any>()).results;
        const indexNames = indexes.map(i => i.name);
        expect(indexNames).toContain('idx_meeting_action_items_meeting');
        expect(indexNames).toContain('idx_meeting_action_items_task');
        expect(indexNames).toContain('idx_meeting_action_items_assignee');

        // Test insertion into meeting_action_items
        await freshD1.prepare(`
          INSERT INTO meeting_action_items (id, meeting_id, title, completed)
          VALUES ('mai_fresh_1', 'mtg_fresh_1', 'Follow up with team', 0)
        `).run();

        const item = await freshD1.prepare(`SELECT * FROM meeting_action_items WHERE id = ?`).bind('mai_fresh_1').first<any>();
        expect(item).not.toBeNull();
        expect(item.title).toBe('Follow up with team');
        expect(item.completed).toBe(0);

        // Re-run ensureSchema to confirm full migration idempotency
        await expect(repo.ensureSchema(true)).resolves.not.toThrow();
      } finally {
        if (fs.existsSync(freshDbPath)) fs.unlinkSync(freshDbPath);
      }
    });
  });

  // ===========================================================================
  // F10: Token Replay / Concurrency Race in Token Redemption
  // ===========================================================================
  describe('F10: Token Replay / Concurrency Race in Token Redemption', () => {
    it('prevents double-redemption of password reset tokens and handles atomic concurrency race', async () => {
      const repo = new DbRepo(d1 as any);
      const userEmail = 'reset.user@example.com';
      const userId = 'usr_reset_target';

      // Seed user
      await d1.prepare(`INSERT INTO users (id, name, email, password_hash) VALUES (?, 'Target User', ?, 'old_hash')`).bind(userId, userEmail).run();

      // Create password reset token
      const token = await repo.createPasswordResetToken(userEmail, 15);
      expect(token).toBeTruthy();

      // 1. First redemption should succeed
      const firstRedeem = await repo.consumePasswordResetToken(token, 'new_secret_hash');
      expect(firstRedeem).not.toBeNull();
      expect(firstRedeem?.id).toBe(userId);

      // Verify password was updated
      const userAfter = await repo.getUserById(userId);
      expect(userAfter?.password_hash).toBe('new_secret_hash');

      // 2. Second sequential redemption must be rejected (return null)
      const secondRedeem = await repo.consumePasswordResetToken(token, 'malicious_replay_hash');
      expect(secondRedeem).toBeNull();

      // Verify password hash was NOT modified by second attempt
      const userFinal = await repo.getUserById(userId);
      expect(userFinal?.password_hash).toBe('new_secret_hash');

      // 3. Concurrency Stress: 10 parallel requests racing to consume the same new token
      const raceToken = await repo.createPasswordResetToken(userEmail, 15);
      const raceResults = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          repo.consumePasswordResetToken(raceToken, `concurrent_hash_${i}`)
        )
      );

      // Exactly ONE caller must succeed (non-null), and 9 must receive null!
      const successfulClaims = raceResults.filter(r => r !== null);
      const rejectedClaims = raceResults.filter(r => r === null);
      expect(successfulClaims.length).toBe(1);
      expect(rejectedClaims.length).toBe(9);
    });

    it('rejects expired password reset tokens', async () => {
      const repo = new DbRepo(d1 as any);
      const userEmail = 'expired.user@example.com';
      const userId = 'usr_expired_target';
      await d1.prepare(`INSERT INTO users (id, name, email, password_hash) VALUES (?, 'Expired User', ?, 'old_hash')`).bind(userId, userEmail).run();

      const expiredToken = 'rst_expired_test';
      await d1.prepare(`
        INSERT INTO password_resets (token, user_id, email, expires_at, created_at)
        VALUES (?, ?, ?, datetime('now', '-5 minutes'), datetime('now', '-20 minutes'))
      `).bind(expiredToken, userId, userEmail).run();

      const result = await repo.consumePasswordResetToken(expiredToken, 'new_hash');
      expect(result).toBeNull();
    });

    it('prevents double-redemption of user invites and handles atomic concurrency race', async () => {
      const repo = new DbRepo(d1 as any);
      const inviteToken = 'inv_concurrency_token';
      const wsId = 'ws_main';
      const email = 'newhire@vollko.example';

      // Insert invite
      await d1.prepare(`
        INSERT INTO user_invites (token, email, workspace_id, role, expires_at)
        VALUES (?, ?, ?, 'member', datetime('now', '+1 day'))
      `).bind(inviteToken, email, wsId).run();

      // 1. First redemption succeeds
      const firstInvite = await repo.validateInvite(inviteToken);
      expect(firstInvite).not.toBeNull();
      expect(firstInvite?.email).toBe(email);

      // 2. Second sequential redemption must return null
      const secondInvite = await repo.validateInvite(inviteToken);
      expect(secondInvite).toBeNull();

      // 3. Concurrency Stress: 10 parallel requests racing to validate the same new invite
      const freshToken = 'inv_race_token';
      await d1.prepare(`
        INSERT INTO user_invites (token, email, workspace_id, role, expires_at)
        VALUES (?, ?, ?, 'member', datetime('now', '+1 day'))
      `).bind(freshToken, 'racehire@vollko.example', wsId).run();

      const raceResults = await Promise.all(
        Array.from({ length: 10 }, () => repo.validateInvite(freshToken))
      );

      const successfulClaims = raceResults.filter(r => r !== null);
      const rejectedClaims = raceResults.filter(r => r === null);
      expect(successfulClaims.length).toBe(1);
      expect(rejectedClaims.length).toBe(9);
    });
  });

  // ===========================================================================
  // F11: ensureWorkspace Destructive Purge of Feedback Users & Evaluations
  // ===========================================================================
  describe('F11: ensureWorkspace Feedback User Data Retention', () => {
    it('preserves @pmtool.internal feedback users and their evaluations when ensureWorkspace is called', async () => {
      const repo = new DbRepo(d1 as any);
      const feedbackUserId = 'usr_feedback_agent_1';
      const feedbackUserEmail = `${feedbackUserId}@pmtool.internal`;

      // 1. Insert evaluator user first (for foreign key), then feedback user and evaluation
      await d1.prepare(`
        INSERT INTO users (id, name, email, role, job_title, department)
        VALUES ('usr_evaluator', 'Evaluator', 'evaluator@corp.com', 'admin', 'Manager', 'Engineering')
      `).run();

      await d1.prepare(`
        INSERT INTO users (id, name, email, role, job_title, department)
        VALUES (?, 'Feedback Agent 1', ?, 'member', 'Reviewer', 'QA')
      `).bind(feedbackUserId, feedbackUserEmail).run();

      await d1.prepare(`
        INSERT INTO people_analyzer_evaluations (
          id, workspace_id, evaluator_id, user_id, period,
          core_values_marks, gwc_ratings, custom_roles, meets_bar, right_person_right_seat, notes
        ) VALUES (
          'eval_fb_1', 'ws_main', 'usr_evaluator', ?, '2026-Q2',
          '[]', '{}', '[]', 1, 1, 'Outstanding performance'
        )
      `).bind(feedbackUserId).run();

      // Also insert a seed account that SHOULD be purged (e.g. @enterprise.com)
      await d1.prepare(`
        INSERT INTO users (id, name, email) VALUES ('usr_obsolete_seed', 'Old Seed', 'dummy@enterprise.com')
      `).run();

      // 2. Call ensureWorkspace
      await repo.ensureWorkspace('ws_main');

      // 3. Verify internal feedback user STILL exists
      const user = await d1.prepare(`SELECT * FROM users WHERE id = ?`).bind(feedbackUserId).first<any>();
      expect(user).not.toBeNull();
      expect(user.email).toBe(feedbackUserEmail);

      // 4. Verify people_analyzer_evaluations for that user STILL exists
      const evalRecord = await d1.prepare(`SELECT * FROM people_analyzer_evaluations WHERE id = 'eval_fb_1'`).first<any>();
      expect(evalRecord).not.toBeNull();
      expect(evalRecord.user_id).toBe(feedbackUserId);

      // 5. Verify obsolete dummy account was indeed purged
      const obsoleteUser = await d1.prepare(`SELECT * FROM users WHERE id = 'usr_obsolete_seed'`).first();
      expect(obsoleteUser).toBeNull();
    });
  });

  // ===========================================================================
  // F12: Missing Unique Index in D1FeedbackRepo.ensureSchema (ON CONFLICT)
  // ===========================================================================
  describe('F12: Missing Unique Index in D1FeedbackRepo.ensureSchema', () => {
    it('creates idx_people_analyzer_bars_ws unique index allowing ON CONFLICT(workspace_id) upserts', async () => {
      // Test on a fresh DB using only D1FeedbackRepo without pre-existing schema.sql
      const freshDbPath = path.resolve(__dirname, `../temp_feedback_schema_${Date.now()}.db`);
      if (fs.existsSync(freshDbPath)) fs.unlinkSync(freshDbPath);
      const freshD1 = new SqliteD1Database(freshDbPath);

      try {
        const feedbackRepo = new D1FeedbackRepo(freshD1 as any);

        // 1. Call ensureSchema
        await feedbackRepo.ensureSchema();

        // 2. Verify unique index exists in sqlite_master
        const indexRow = await freshD1.prepare(`
          SELECT name, sql FROM sqlite_master
          WHERE type = 'index' AND name = 'idx_people_analyzer_bars_ws'
        `).first<any>();

        expect(indexRow).not.toBeNull();
        expect(indexRow.name).toBe('idx_people_analyzer_bars_ws');

        // 3. Perform saveBarStandard (first insert)
        await expect(feedbackRepo.saveBarStandard({
          id: 'bar_ws_1',
          workspaceId: 'ws_unique_test',
          teamId: 'leadership',
          minPlus: 3,
          maxPlusMinus: 2,
          maxMinus: 0,
          requireAllGwcYes: true,
        })).resolves.not.toThrow();

        // 4. Perform saveBarStandard again for the SAME workspace (triggers ON CONFLICT(workspace_id) DO UPDATE)
        await expect(feedbackRepo.saveBarStandard({
          id: 'bar_ws_1_updated',
          workspaceId: 'ws_unique_test',
          teamId: 'leadership',
          minPlus: 4,
          maxPlusMinus: 1,
          maxMinus: 0,
          requireAllGwcYes: true,
        })).resolves.not.toThrow();

        // 5. Verify exactly 1 bar standard exists and has updated thresholds
        const bars = (await freshD1.prepare(`SELECT * FROM people_analyzer_bars WHERE workspace_id = 'ws_unique_test'`).all<any>()).results;
        expect(bars.length).toBe(1);
        expect(bars[0].min_plus).toBe(4);
        expect(bars[0].max_plus_minus).toBe(1);
      } finally {
        if (fs.existsSync(freshDbPath)) fs.unlinkSync(freshDbPath);
      }
    });
  });

  // ===========================================================================
  // F13: Asynchronous Init Race & Compaction Loss in WorkspaceSyncDO
  // ===========================================================================
  describe('F13: WorkspaceSyncDO Async Init Race & Compaction Loss', () => {
    it('coalesces concurrent requests during asynchronous initialization via shared initPromise', async () => {
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const state: any = {
        id: { toString: () => 'ws_sync_init_race' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      // Seed storage with a document snapshot
      const initialDoc = new Y.Doc();
      const initialText = initialDoc.getText('content');
      initialText.insert(0, 'Concurrent init verified');
      const snapshot = Y.encodeStateAsUpdate(initialDoc);
      await storage.put({
        'doc:snapshot:doc_shared_init': snapshot,
        'meta:timestamps': { doc_shared_init: 123456789 },
      });

      const doInstance = new WorkspaceSyncDO(state, env);

      // Launch 25 concurrent read requests to ensureInitialized simultaneously
      const requests = Array.from({ length: 25 }, () =>
        doInstance.fetch(new Request('http://internal/doc-content?docId=doc_shared_init'))
      );

      const responses = await Promise.all(requests);
      for (const res of responses) {
        expect(res.status).toBe(200);
        const data = (await res.json()) as any;
        expect(data.docId).toBe('doc_shared_init');
        expect(data.text).toBe('Concurrent init verified');
        expect(data.timestamp).toBe(123456789);
      }
    });

    it('immediately persists document snapshots to storage upon mutation, surviving isolate termination', async () => {
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const state1: any = {
        id: { toString: () => 'ws_sync_durability' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      // 1. Isolate A: creates doc and mutates content via HTTP /set-doc-content
      const doInstanceA = new WorkspaceSyncDO(state1, env);
      const setRes = await doInstanceA.fetch(new Request('http://internal/set-doc-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId: 'doc_survive_isolate', text: 'Important persistent state' }),
      }));
      expect(setRes.status).toBe(200);

      // 2. VERIFY: Snapshot was immediately written to storage WITHOUT awaiting 10s alarm!
      const storedSnapshot = await storage.get('doc:snapshot:doc_survive_isolate');
      expect(storedSnapshot).toBeDefined();
      expect(storedSnapshot.byteLength).toBeGreaterThan(0);

      // 3. Simulate Isolate A crash/termination: Discard instance A completely
      // Create Isolate B pointing to the exact same persistent storage
      const state2: any = {
        id: { toString: () => 'ws_sync_durability' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };
      const doInstanceB = new WorkspaceSyncDO(state2, env);

      // 4. Isolate B recovers state directly from storage
      const readRes = await doInstanceB.fetch(new Request('http://internal/doc-content?docId=doc_survive_isolate'));
      expect(readRes.status).toBe(200);
      const readData = (await readRes.json()) as any;
      expect(readData.docId).toBe('doc_survive_isolate');
      expect(readData.text).toBe('Important persistent state');
    });

    it('supports case "update" event and persists WebSocket mutations across isolate reboots', async () => {
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const state: any = {
        id: { toString: () => 'ws_sync_ws_update' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      const doInstance1 = new WorkspaceSyncDO(state, env);
      const ws = new MockDOWebSocket();

      // Create Yjs update
      const clientDoc = new Y.Doc();
      const ytext = clientDoc.getText('content');
      ytext.insert(0, 'WebSocket Realtime Edit');
      const updateBytes = Y.encodeStateAsUpdate(clientDoc);
      const updateB64 = toBase64(updateBytes);

      // Send { event: 'update', data: { docId, update } }
      await doInstance1.webSocketMessage(ws as any, JSON.stringify({
        event: 'update',
        data: { docId: 'doc_ws_crdt', update: updateB64 }
      }));

      // Verify ack received
      expect(ws.sent.length).toBe(1);
      const ack = JSON.parse(ws.sent[0]);
      expect(ack.event).toBe('update:ack');
      expect(ack.data.success).toBe(true);

      // Verify immediate snapshot persistence in DO storage
      const stored = await storage.get('doc:snapshot:doc_ws_crdt');
      expect(stored).toBeDefined();

      // Spawn a new DO instance to verify isolate reboot persistence
      const doInstance2 = new WorkspaceSyncDO(state, env);
      const queryRes = await doInstance2.fetch(new Request('http://internal/doc-content?docId=doc_ws_crdt'));
      expect(queryRes.status).toBe(200);
      const queryData = (await queryRes.json()) as any;
      expect(queryData.text).toBe('WebSocket Realtime Edit');
    });
  });
});
