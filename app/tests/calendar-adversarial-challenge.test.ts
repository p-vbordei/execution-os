import { describe, it, expect, beforeEach } from 'vitest';
// @ts-ignore
import { DatabaseSync } from 'node:sqlite';
// @ts-ignore
import fs from 'node:fs';
import app from '../src/index';
import {
  encryptToken,
  decryptToken,
  encodeOAuthState,
  decodeOAuthState,
  calculateFreeSlots,
  intersectAvailabilities,
  mergeIntervals,
  subtractIntervals,
  TaskSyncService,
  MemoryCalendarRepository,
  D1CalendarRepository,
} from '../src/modules/calendar';
import type { WorkingHoursRule, MeetingActionItem } from '../src/modules/calendar/types';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Calendar Engine Adversarial Challenge & Stress Suite (Milestone 2)', () => {
  let env: Env;
  const masterSecret = 'super-secret-passphrase-calendar-engine-2026';

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
    env.CALENDAR_ENCRYPTION_KEY = masterSecret;
  });

  // ===========================================================================
  // 1. AES-256-GCM CRYPTOGRAPHIC STRESS HARNESS
  // ===========================================================================
  describe('1. AES-256-GCM Cryptographic Stress & Tampering', () => {
    it('1.1 Tampered ciphertext: single-bit flip anywhere in ciphertext body is rejected by GCM tag verification', async () => {
      const plaintext = 'oauth2_refresh_token_very_secret_enterprise_credentials_12345';
      const ciphertextBase64 = await encryptToken(plaintext, masterSecret);

      const binary = atob(ciphertextBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      // Total length = 12 (IV) + plaintext.length + 16 (auth tag)
      expect(bytes.length).toBe(12 + plaintext.length + 16);

      // Mutate bytes in the ciphertext body
      const testIndices = [12, 12 + Math.floor(plaintext.length / 2), 12 + plaintext.length - 1];
      for (const idx of testIndices) {
        const corrupted = new Uint8Array(bytes);
        corrupted[idx] ^= 0x01; // flip 1 bit

        let corruptedBinary = '';
        for (let j = 0; j < corrupted.length; j++) {
          corruptedBinary += String.fromCharCode(corrupted[j]);
        }
        const corruptedBase64 = btoa(corruptedBinary);

        await expect(decryptToken(corruptedBase64, masterSecret)).rejects.toThrow();
      }
    });

    it('1.2 Tampered authentication tag: single-bit flip in 16-byte tag is rejected', async () => {
      const plaintext = 'access_token_super_secret_payload';
      const ciphertextBase64 = await encryptToken(plaintext, masterSecret);

      const binary = atob(ciphertextBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      // Tag is located at the last 16 bytes
      const tagIndices = [bytes.length - 16, bytes.length - 8, bytes.length - 1];
      for (const idx of tagIndices) {
        const corrupted = new Uint8Array(bytes);
        corrupted[idx] ^= 0x01; // flip 1 bit

        let corruptedBinary = '';
        for (let j = 0; j < corrupted.length; j++) {
          corruptedBinary += String.fromCharCode(corrupted[j]);
        }
        const corruptedBase64 = btoa(corruptedBinary);

        await expect(decryptToken(corruptedBase64, masterSecret)).rejects.toThrow();
      }
    });

    it('1.3 Tampered IV: single-bit flip in 12-byte IV causes GCM tag mismatch', async () => {
      const plaintext = 'access_token_with_tampered_iv';
      const ciphertextBase64 = await encryptToken(plaintext, masterSecret);

      const binary = atob(ciphertextBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      // IV indices: 0..11
      const ivIndices = [0, 5, 11];
      for (const idx of ivIndices) {
        const corrupted = new Uint8Array(bytes);
        corrupted[idx] ^= 0x01;

        let corruptedBinary = '';
        for (let j = 0; j < corrupted.length; j++) {
          corruptedBinary += String.fromCharCode(corrupted[j]);
        }
        const corruptedBase64 = btoa(corruptedBinary);

        await expect(decryptToken(corruptedBase64, masterSecret)).rejects.toThrow();
      }
    });

    it('1.4 Truncated IV payloads (< 12 bytes): explicitly throws "data too short"', async () => {
      const testLengths = [0, 1, 2, 5, 10, 11, 12];
      for (const len of testLengths) {
        if (len === 0) {
          expect(await decryptToken('', masterSecret)).toBe('');
          continue;
        }
        const rawBytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) rawBytes[i] = i + 1;

        let binary = '';
        for (let i = 0; i < rawBytes.length; i++) binary += String.fromCharCode(rawBytes[i]);
        const base64 = btoa(binary);

        await expect(decryptToken(base64, masterSecret)).rejects.toThrow('data too short');
      }
    });

    it('1.5 Truncated ciphertext or tag (< 16-byte tag): Web Crypto rejects incomplete payload', async () => {
      const shortLengths = [13, 15, 20, 27];
      for (const len of shortLengths) {
        const rawBytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) rawBytes[i] = 42;

        let binary = '';
        for (let i = 0; i < rawBytes.length; i++) binary += String.fromCharCode(rawBytes[i]);
        const base64 = btoa(binary);

        await expect(decryptToken(base64, masterSecret)).rejects.toThrow();
      }
    });

    it('1.6 Key derivation and password mismatch: wrong passphrase fails authentication', async () => {
      const ciphertext = await encryptToken('my_precious_oauth_token', masterSecret);

      await expect(decryptToken(ciphertext, masterSecret + 'x')).rejects.toThrow();
      await expect(decryptToken(ciphertext, masterSecret.slice(0, -1))).rejects.toThrow();
      await expect(decryptToken(ciphertext, 'different-passphrase')).rejects.toThrow();
    });

    it('1.7 Extreme keys: empty string key and massive 100k-char key operate cleanly', async () => {
      const emptyKey = '';
      const text = 'token_protected_by_empty_key';
      const cipherEmpty = await encryptToken(text, emptyKey);
      expect(await decryptToken(cipherEmpty, emptyKey)).toBe(text);
      await expect(decryptToken(cipherEmpty, 'non_empty')).rejects.toThrow();

      const massiveKey = 'K'.repeat(100_000);
      const cipherMassive = await encryptToken(text, massiveKey);
      expect(await decryptToken(cipherMassive, massiveKey)).toBe(text);
      await expect(decryptToken(cipherMassive, massiveKey + '1')).rejects.toThrow();
    });

    it('1.8 Unicode, multibyte, emoji, and null bytes in plaintext survive encrypt/decrypt roundtrip', async () => {
      const complexInputs = [
        '   \t\r\n   ',
        '🔑 Token 🚀 🇷🇴 Românește: ș, ț, â, î, ă — Ceaușescu & Țăpuș',
        'Unicode CJK: 微信登录 密钥 令牌 - こんにちは',
        'Surrogate pairs & symbols: 𝕸𝖆𝖌𝖎𝖈 🂡 ♠️ ♥️ 🛑 ⚠️ 🌟',
        'Null byte embedded: token\0part1\0part2\0end',
        JSON.stringify({ nested: { array: [1, 2, 3], unicode: '⚡️' }, nullVal: null }),
      ];

      for (const input of complexInputs) {
        const encrypted = await encryptToken(input, masterSecret);
        const decrypted = await decryptToken(encrypted, masterSecret);
        expect(decrypted).toBe(input);
      }
    });

    it('1.9 Large payload (~1MB) encrypts and decrypts with correct data integrity', async () => {
      const largePayload = 'X'.repeat(1024 * 1024);
      const encrypted = await encryptToken(largePayload, masterSecret);
      const decrypted = await decryptToken(encrypted, masterSecret);
      expect(decrypted.length).toBe(1024 * 1024);
      expect(decrypted).toBe(largePayload);
    });

    it('1.10 Malformed Base64 string to decryptToken throws error gracefully', async () => {
      await expect(decryptToken('not_a_valid_base64!@#$%', masterSecret)).rejects.toThrow();
    });

    it('1.11 OAuth State encode/decode: URL-safety, arbitrary Unicode, and corrupt state rejection', () => {
      const testCases = [
        { u: 'usr_1', s: 'simple' },
        { u: 'usr_2', romanian: 'Ședință de sincronizare cu echipă', query: 'a=1&b=2+3/4' },
        { u: 'usr_3', emojis: '🎉 🇷🇴 🚀 🔥' },
        { nested: { level1: { level2: { val: [true, false, null, 123.45] } } } },
      ];

      for (const tc of testCases) {
        const encoded = encodeOAuthState(tc);
        expect(encoded).not.toMatch(/[+/=]/);

        const decoded = decodeOAuthState(encoded);
        expect(decoded).toEqual(tc);
      }

      expect(() => decodeOAuthState('')).toThrow('Invalid state string');
      expect(() => decodeOAuthState(null as any)).toThrow('Invalid state string');
      expect(() => decodeOAuthState('not-base64-json-???')).toThrow();
      expect(() => decodeOAuthState(btoa('plain text not json'))).toThrow();
    });
  });

  // ===========================================================================
  // 2. AVAILABILITY SLOT INTERSECTION STRESS HARNESS
  // ===========================================================================
  describe('2. Availability Slot Intersection Stress & Edge Cases', () => {
    const dayStart = Date.UTC(2026, 8, 14, 0, 0, 0);
    const dayEnd = Date.UTC(2026, 8, 14, 23, 59, 59, 999);
    const workRules: WorkingHoursRule[] = [
      { dayOfWeek: 1, startHour: 9, startMinute: 0, endHour: 17, endMinute: 0 },
    ];

    it('2.1 mergeIntervals: handles overlapping, engulfing, duplicate, and out-of-order intervals', () => {
      const unsorted = [
        { startMs: 500, endMs: 600 },
        { startMs: 100, endMs: 300 },
        { startMs: 200, endMs: 400 },
        { startMs: 150, endMs: 250 },
        { startMs: 100, endMs: 300 },
        { startMs: 400, endMs: 450 },
      ];

      const merged = mergeIntervals(unsorted);
      expect(merged).toEqual([
        { startMs: 100, endMs: 450 },
        { startMs: 500, endMs: 600 },
      ]);
    });

    it('2.2 subtractIntervals: slices multiple overlapping and boundary blocks cleanly', () => {
      const base = { startMs: 100, endMs: 1000 };
      const blocked = [
        { startMs: 50, endMs: 150 },
        { startMs: 300, endMs: 400 },
        { startMs: 350, endMs: 450 },
        { startMs: 950, endMs: 1050 },
        { startMs: 1200, endMs: 1300 },
        { startMs: 10, endMs: 50 },
      ];

      const free = subtractIntervals(base, blocked);
      expect(free).toEqual([
        { startMs: 150, endMs: 300 },
        { startMs: 450, endMs: 950 },
      ]);
    });

    it('2.3 Back-to-back meetings: contiguous busy slots leave no phantom gap', () => {
      const busySlots = [
        { startMs: Date.UTC(2026, 8, 14, 9, 0, 0), endMs: Date.UTC(2026, 8, 14, 10, 0, 0) },
        { startMs: Date.UTC(2026, 8, 14, 10, 0, 0), endMs: Date.UTC(2026, 8, 14, 11, 0, 0) },
        { startMs: Date.UTC(2026, 8, 14, 11, 0, 0), endMs: Date.UTC(2026, 8, 14, 12, 0, 0) },
      ];

      const slots = calculateFreeSlots(dayStart, dayEnd, workRules, busySlots, 30);
      expect(slots.length).toBe(10);
      expect(slots[0].startMs).toBe(Date.UTC(2026, 8, 14, 12, 0, 0));
      expect(slots[slots.length - 1].endMs).toBe(Date.UTC(2026, 8, 14, 17, 0, 0));
    });

    it('2.4 Edge conditions: slotDurationMinutes=0 correctly returns []', () => {
      // Inverted query range
      expect(calculateFreeSlots(dayEnd, dayStart, workRules, [], 30)).toEqual([]);
      expect(calculateFreeSlots(dayStart, dayStart, workRules, [], 30)).toEqual([]);

      // Negative slotDurationMinutes correctly returns []
      expect(calculateFreeSlots(dayStart, dayEnd, workRules, [], -15)).toEqual([]);

      // Object query mode with slotDurationMinutes = 0 correctly returns []
      const objModeZero = calculateFreeSlots({
        startRange: new Date(dayStart).toISOString(),
        endRange: new Date(dayEnd).toISOString(),
        slotDurationMinutes: 0,
        workingHours: workRules,
      });
      expect(objModeZero).toEqual([]);

      // Remediated numeric overload:
      // In slot-calculator.ts line 142: `const slotDurationMinutes = arg5 ?? 30;`
      // When arg5 is 0, (0 ?? 30) evaluates to 0 and returns [].
      const numericZeroSlots = calculateFreeSlots(dayStart, dayEnd, workRules, [], 0);
      expect(numericZeroSlots).toEqual([]);
    });

    it('2.5 Out-of-order busy slots array produces strictly chronological free slots', () => {
      const reversedBusy = [
        { startMs: Date.UTC(2026, 8, 14, 15, 0, 0), endMs: Date.UTC(2026, 8, 14, 16, 0, 0) },
        { startMs: Date.UTC(2026, 8, 14, 10, 0, 0), endMs: Date.UTC(2026, 8, 14, 11, 0, 0) },
        { startMs: Date.UTC(2026, 8, 14, 13, 0, 0), endMs: Date.UTC(2026, 8, 14, 14, 0, 0) },
      ];

      const slots = calculateFreeSlots(dayStart, dayEnd, workRules, reversedBusy, 30);
      expect(slots.length).toBe(10);
      for (let i = 1; i < slots.length; i++) {
        expect(slots[i].startMs).toBeGreaterThanOrEqual(slots[i - 1].endMs);
      }
    });

    it('2.6 Large buffer times engulf entire day producing zero free slots', () => {
      const busy = [{ startMs: Date.UTC(2026, 8, 14, 12, 0, 0), endMs: Date.UTC(2026, 8, 14, 13, 0, 0) }];
      const slots = calculateFreeSlots(dayStart, dayEnd, workRules, busy, 30, 300, 300);
      expect(slots.length).toBe(0);
    });

    it('2.7 Multi-attendee intersectAvailabilities with edge conditions', () => {
      const a1 = [
        { startMs: 1000, endMs: 2000 },
        { startMs: 3000, endMs: 4000 },
      ];
      const a2 = [
        { startMs: 1500, endMs: 2500 },
        { startMs: 3500, endMs: 5000 },
      ];
      const a3 = [
        { startMs: 1800, endMs: 2200 },
        { startMs: 3600, endMs: 3900 },
      ];

      const mutual = intersectAvailabilities([a1, a2, a3]);
      expect(mutual).toEqual([
        { startMs: 1800, endMs: 2000 },
        { startMs: 3600, endMs: 3900 },
      ]);

      expect(intersectAvailabilities([])).toEqual([]);
      expect(intersectAvailabilities([a1])).toEqual(a1);
      expect(intersectAvailabilities([[], a2])).toEqual([]);
      expect(intersectAvailabilities([a1, []])).toEqual([]);

      const disjoint1 = [{ startMs: 100, endMs: 200 }];
      const disjoint2 = [{ startMs: 300, endMs: 400 }];
      expect(intersectAvailabilities([disjoint1, disjoint2])).toEqual([]);
    });

    it('2.8 Object query mode (AvailabilityQuery) with FreeBusySlot strings and multi-day', () => {
      const res = calculateFreeSlots({
        startRange: '2026-09-14T00:00:00Z',
        endRange: '2026-09-14T23:59:59Z',
        slotDurationMinutes: 60,
        workingHours: workRules,
        busySlots: [
          { start: '2026-09-14T12:00:00Z', end: '2026-09-14T13:00:00Z' },
        ],
        bufferBeforeMinutes: 0,
        bufferAfterMinutes: 0,
      });

      expect(res.length).toBe(7);
      expect(res[0].start).toBe('2026-09-14T09:00:00.000Z');
      expect(res[0].end).toBe('2026-09-14T10:00:00.000Z');
      expect(res.some((s: any) => s.start.includes('12:00:00'))).toBe(false);
    });
  });

  // ===========================================================================
  // 3. BIDIRECTIONAL TASK SYNCHRONIZATION STRESS HARNESS
  // ===========================================================================
  describe('3. Bidirectional Task Synchronization & Referential Integrity', () => {
    it('3.1 Remediated TaskSyncService: successfully creates task in tasks table conforming to schema', async () => {
      // Create real in-memory SQLite database running the exact production schema.sql
      const sqliteDb = new DatabaseSync(':memory:');
      const schemaSql = fs.readFileSync('schema.sql', 'utf8');
      sqliteDb.exec(schemaSql);

      const mockD1 = {
        prepare(sql: string) {
          return {
            bind(...args: any[]) {
              return {
                run: async () => sqliteDb.prepare(sql).run(...args),
                all: async () => ({ results: sqliteDb.prepare(sql).all(...args) }),
                first: async () => sqliteDb.prepare(sql).get(...args) || null,
              };
            },
          };
        },
      };

      const taskSync = new TaskSyncService(mockD1 as any);
      const actionItem: MeetingActionItem = {
        id: 'act_test_sync_success',
        agendaId: 'mtg_test',
        task: 'Action item that successfully inserts into tasks',
        isCompleted: false,
        createdAt: Date.now(),
      };

      const taskId = await taskSync.syncActionItemToTask(actionItem, 'ws_main');
      expect(taskId).toBe('tsk_mtg_act_test_sync_success');

      // Verify the task is genuinely present in the tasks table
      const row: any = sqliteDb.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
      expect(row).toBeDefined();
      expect(row.title).toBe('[L10 To-Do] Action item that successfully inserts into tasks');
      expect(row.status).toBe('todo');
    });

    it('3.2 Referential integrity: Foreign key cascade / SET NULL in meeting_action_items', () => {
      const sqliteDb = new DatabaseSync(':memory:');
      sqliteDb.exec('PRAGMA foreign_keys = ON;');
      const schemaSql = fs.readFileSync('schema.sql', 'utf8');
      sqliteDb.exec(schemaSql);

      // 1. Insert a workspace task (without updated_at)
      sqliteDb.prepare(`
        INSERT INTO tasks (id, workspace_id, title, status, created_at)
        VALUES ('tsk_ref_1', 'ws_main', 'Referential Task', 'todo', 'now')
      `).run();

      // 2. Insert linked meeting action item
      sqliteDb.prepare(`
        INSERT INTO meeting_action_items (id, meeting_id, task_id, title, due_date, completed, created_at, updated_at)
        VALUES ('act_ref_1', 'mtg_1', 'tsk_ref_1', 'Action Ref 1', '2026-09-20', 0, 'now', 'now')
      `).run();

      const beforeDelete: any = sqliteDb.prepare('SELECT * FROM meeting_action_items WHERE id = ?').get('act_ref_1');
      expect(beforeDelete.task_id).toBe('tsk_ref_1');

      // 3. Delete task from tasks table
      sqliteDb.prepare('DELETE FROM tasks WHERE id = ?').run('tsk_ref_1');

      // 4. Verify foreign key invariant: task_id is SET NULL, not orphaned or deleted
      const afterDelete: any = sqliteDb.prepare('SELECT * FROM meeting_action_items WHERE id = ?').get('act_ref_1');
      expect(afterDelete).toBeDefined();
      expect(afterDelete.task_id).toBeNull();
    });

    it('3.3 Board Task update to "done" and reverse hook behavior via taskRouter.patch', async () => {
      // 1. Create a task directly on the board
      const createRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            id: 'tsk_mtg_act_board_hook',
            title: '[L10 To-Do] Verify Reverse Sync Hook',
            status: 'todo',
          }),
        }) as any,
        env
      );
      expect(createRes.status).toBe(200);

      // 2. Patch task status to done
      const patchDoneRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_mtg_act_board_hook', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ status: 'done' }),
        }) as any,
        env
      );
      expect(patchDoneRes.status).toBe(200);
      const patchDoneBody = (await patchDoneRes.json()) as any;
      expect(patchDoneBody.task.status).toBe('done');

      // 3. Patch task status back to todo
      const patchTodoRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_mtg_act_board_hook', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ status: 'todo' }),
        }) as any,
        env
      );
      expect(patchTodoRes.status).toBe(200);
      const patchTodoBody = (await patchTodoRes.json()) as any;
      expect(patchTodoBody.task.status).toBe('todo');
    });

    it('3.4 Idempotence and non-existent IDs in task sync service', async () => {
      const taskSync = new TaskSyncService(env.DB);

      // Non-existent task ID gracefully resolves without uncaught exception
      await expect(taskSync.syncTaskStatusToActionItem('tsk_non_existent_9999', 'done')).resolves.not.toThrow();
      await expect(taskSync.updateActionItemStatus('act_non_existent_9999', true)).resolves.not.toThrow();

      // No DB instance (memory-only mode)
      const noDbSync = new TaskSyncService(undefined);
      await expect(noDbSync.syncTaskStatusToActionItem('tsk_any', 'done')).resolves.not.toThrow();
      await expect(noDbSync.updateActionItemStatus('act_any', true)).resolves.not.toThrow();
    });

    it('3.5 D1CalendarRepository and MemoryCalendarRepository contract equivalence', async () => {
      const memRepo = new MemoryCalendarRepository(masterSecret);
      const d1Repo = new D1CalendarRepository(env.DB, masterSecret);

      const connData = {
        id: 'conn_test_contract',
        userId: 'usr_contract_test',
        provider: 'mock' as const,
        accountEmail: 'test@vollko.example',
        accessToken: 'access_secret_123',
        refreshToken: 'refresh_secret_456',
        expiresAt: Date.now() + 3600000,
        scopes: ['calendar.read', 'calendar.write'],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await memRepo.saveConnection(connData);
      await d1Repo.saveConnection(connData);

      const memConn = await memRepo.getConnectionById(connData.id);
      const d1Conn = await d1Repo.getConnectionById(connData.id);

      expect(memConn?.accessToken).toBe('access_secret_123');
      expect(memConn?.refreshToken).toBe('refresh_secret_456');

      expect(d1Conn?.accessToken).toBe('access_secret_123');
      expect(d1Conn?.refreshToken).toBe('refresh_secret_456');

      await memRepo.deleteConnection(connData.id);
      await d1Repo.deleteConnection(connData.id);

      expect(await memRepo.getConnectionById(connData.id)).toBeNull();
      expect(await d1Repo.getConnectionById(connData.id)).toBeNull();
    });
  });
});
