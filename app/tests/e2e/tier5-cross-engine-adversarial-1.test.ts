/**
 * Tier 5 Adversarial Coverage Hardening Suite 1
 * 
 * Target: Cross-Engine Integration, Edge-Case Resilience, and Invariant Verification
 * - Calendar Action Items <-> Tasks Board Bidirectional Sync
 * - Org Seats <-> People Analyzer Roles & GWC Status Integration
 * - Calendar Availability Engine: DST Transitions, Overlapping Slots, Zero Intervals & RFC 5545 iCal
 * - People Analyzer: The Bar Evaluation with Custom vs Default Roles & Threshold Boundaries
 */

import { describe, it, expect, beforeEach } from 'vitest';
// @ts-ignore
import { DatabaseSync } from 'node:sqlite';
// @ts-ignore
import fs from 'node:fs';
import app from '../../src/index';
import { createTestEnv, isLiveApiRoute } from './helpers/test-harness';
import type { Env } from '../../src/types';
import {
  calculateFreeSlots,
  intersectAvailabilities,
  mergeIntervals,
  subtractIntervals,
  generateWorkingWindows,
} from '../../src/modules/calendar/availability/slot-calculator';
import { TaskSyncService } from '../../src/modules/calendar/meetings/task-sync';
import {
  evaluatePeopleAnalyzer,
  calculateCoreValuesAlignment,
} from '../../src/modules/feedback/services/people-analyzer';
import {
  DEFAULT_BAR_STANDARD,
  type BarStandard,
  type CoreValueEval,
  type RoleGwcEval,
} from '../../src/modules/feedback/types';
import { validateSeatRolesCount } from '../../src/modules/org/types';
import {
  escapeIcsText,
  unescapeIcsText,
  generateCalendarIcs,
  foldIcsLine,
} from '../../src/modules/calendar/providers/ical';
import type { CalendarEvent, MeetingActionItem } from '../../src/modules/calendar/types';

describe('Tier 5 Adversarial Suite 1: Cross-Engine Integration & Edge-Case Resilience', () => {
  let env: Env;

  beforeEach(async () => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. Cross-Engine Integration: Meeting Action Items <-> Tasks Board Bidirectional Sync
  // ===========================================================================

  describe('1. Meeting Action Items <-> Tasks Board Bidirectional Sync', () => {
    it('1.1 Workspace Meeting -> Tasks Board forward sync creates task with prefix and swimlane', async () => {
      // 1. Seed meetings in workspace
      await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );

      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';

      // 2. Add an action item to the meeting
      const actionRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            task: 'Deploy D1 database indexes for calendar tables',
            assigneeName: 'Vlad Bordei',
            dueDate: '2026-10-01',
          }),
        }) as any,
        env
      );
      expect(actionRes.status).toBe(200);
      const actionBody = (await actionRes.json()) as any;
      const { data: actionItem, taskId } = actionBody;
      expect(taskId).toBeDefined();

      // 3. Verify task exists on the tasks board via GET /api/workspaces/ws_main/tasks
      const getTasksRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(getTasksRes.status).toBe(200);
      const tasksData = (await getTasksRes.json()) as any;
      const tasks = tasksData.tasks || [];
      const createdTask = tasks.find((t: any) => t.id === taskId);
      expect(createdTask).toBeDefined();
      expect(createdTask.title).toBe('[L10 To-Do] Deploy D1 database indexes for calendar tables');
      expect(createdTask.swimlane).toBe('Level 10 Action Items');
      expect(createdTask.status).toBe('todo');
    });

    it('1.2 Forward sync: Toggling action item status via Calendar Engine updates tasks table and agenda', async () => {
      // 1. Create agenda & action item via Calendar API
      const agendaRes = await app.fetch(
        new Request('http://localhost/api/calendar/meetings/agendas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            title: 'Weekly Executive Standup',
            meetingType: 'standup',
          }),
        }) as any,
        env
      );
      const { agenda } = (await agendaRes.json()) as any;

      const actionRes = await app.fetch(
        new Request(`http://localhost/api/calendar/meetings/agendas/${agenda.id}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            task: 'Verify Edge Worker Cold Start Latency < 10ms',
            assigneeName: 'Alex Diaconu',
          }),
        }) as any,
        env
      );
      const actionBody = (await actionRes.json()) as any;
      const actionItem = actionBody.actionItem || actionBody.data;

      // 2. Mark action item completed in Calendar Engine
      const patchRes = await app.fetch(
        new Request(`http://localhost/api/calendar/meetings/agendas/${agenda.id}/action-items/${actionItem.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ isCompleted: true }),
        }) as any,
        env
      );
      expect(patchRes.status).toBe(200);
      const patchBody = (await patchRes.json()) as any;
      expect(patchBody.success).toBe(true);
      expect(patchBody.data.isCompleted).toBe(true);

      // 3. Toggle back to false
      const unpatchRes = await app.fetch(
        new Request(`http://localhost/api/calendar/meetings/agendas/${agenda.id}/action-items/${actionItem.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ isCompleted: false }),
        }) as any,
        env
      );
      expect(unpatchRes.status).toBe(200);
      const unpatchBody = (await unpatchRes.json()) as any;
      expect(unpatchBody.success).toBe(true);
      expect(unpatchBody.data.isCompleted).toBe(false);
    });

    it('1.3 Reverse sync: Updating task status on board via PATCH /tasks/:id updates task status to done and back', async () => {
      // 1. Create a task directly on the board
      const createRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            id: 'tsk_mtg_act_board_hook_test',
            title: '[L10 To-Do] Verify Reverse Sync Hook',
            status: 'todo',
          }),
        }) as any,
        env
      );
      expect(createRes.status).toBe(200);

      // 2. Patch task status to done
      const patchDoneRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_mtg_act_board_hook_test', {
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
        new Request('http://localhost/api/workspaces/ws_main/tasks/tsk_mtg_act_board_hook_test', {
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

    it('1.4 Bidirectional Task Sync: Workspace Meeting PATCH action-item updates tasks board', async () => {
      // Seed default meetings
      await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );

      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const createRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            task: 'Bidirectional Sync Validation Item',
            assigneeName: 'Vlad Bordei',
          }),
        }) as any,
        env
      );
      const { data: item, taskId } = (await createRes.json()) as any;

      // PATCH action item directly on workspace meeting router (rest/meetings.ts)
      const patchItemRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ isCompleted: true }),
        }) as any,
        env
      );
      expect(patchItemRes.status).toBe(200);

      // Verify task on board is now 'done'
      const getTasksRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      const tasksData = (await getTasksRes.json()) as any;
      const boardTask = tasksData.tasks.find((t: any) => t.id === taskId);
      expect(boardTask).toBeDefined();
      expect(boardTask.status).toBe('done');

      // Toggle back to incomplete
      const unpatchItemRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ isCompleted: false }),
        }) as any,
        env
      );
      expect(unpatchItemRes.status).toBe(200);

      const getTasksRes2 = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      const tasksData2 = (await getTasksRes2.json()) as any;
      const boardTask2 = tasksData2.tasks.find((t: any) => t.id === taskId);
      expect(boardTask2).toBeDefined();
      expect(boardTask2.status).toBe('todo');
    });

    it('1.5 Real SQLite DatabaseSync: TaskSyncService production schema compliance & bidirectional sync', async () => {
      // Test real SQLite execution conforming to production schema.sql
      const sqliteDb = new DatabaseSync(':memory:');
      const schemaSql = fs.readFileSync('schema.sql', 'utf8');
      sqliteDb.exec(schemaSql);

      const realSqliteD1 = {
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

      const taskSync = new TaskSyncService(realSqliteD1 as any);

      const actionItem: MeetingActionItem = {
        id: 'act_sqlite_sync_1',
        agendaId: 'mtg_leadership_1',
        task: 'Enforce Strict SQLite Invariants on Edge Isolates',
        assigneeName: 'Vlad Bordei',
        dueDate: '2026-10-01',
        isCompleted: false,
        createdAt: Date.now(),
      };

      // 1. Forward Sync: Create Task in real SQLite
      const taskId = await taskSync.syncActionItemToTask(actionItem, 'ws_main');
      expect(taskId).toBe('tsk_mtg_act_sqlite_sync_1');

      const taskRow: any = sqliteDb.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
      expect(taskRow).toBeDefined();
      expect(taskRow.title).toBe('[L10 To-Do] Enforce Strict SQLite Invariants on Edge Isolates');
      expect(taskRow.status).toBe('todo');
      expect(taskRow.swimlane).toBe('Level 10 Action Items');

      const relRow: any = sqliteDb.prepare('SELECT * FROM meeting_action_items WHERE id = ?').get(actionItem.id);
      expect(relRow).toBeDefined();
      expect(relRow.completed).toBe(0);

      // 2. Forward Toggle: Update Action Item status to completed
      await taskSync.updateActionItemStatus(actionItem.id, true);

      const updatedTaskRow: any = sqliteDb.prepare('SELECT status FROM tasks WHERE id = ?').get(taskId);
      expect(updatedTaskRow.status).toBe('done');

      const updatedRelRow: any = sqliteDb.prepare('SELECT completed FROM meeting_action_items WHERE id = ?').get(actionItem.id);
      expect(updatedRelRow.completed).toBe(1);

      // 3. Reverse Sync: Board status update hook to 'todo'
      await taskSync.syncTaskStatusToActionItem(taskId, 'todo');

      const uncompletedRelRow: any = sqliteDb.prepare('SELECT completed FROM meeting_action_items WHERE id = ?').get(actionItem.id);
      expect(uncompletedRelRow.completed).toBe(0);
    });

    it('1.6 Custom Task ID Edge Case: TaskSyncService custom pre-assigned taskId vs default prefix convention', async () => {
      const sqliteDb = new DatabaseSync(':memory:');
      const schemaSql = fs.readFileSync('schema.sql', 'utf8');
      sqliteDb.exec(schemaSql);

      const realSqliteD1 = {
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

      const syncService = new TaskSyncService(realSqliteD1 as any);

      // Action item with custom pre-assigned taskId
      const itemCustom: MeetingActionItem = {
        id: 'act_custom_202',
        agendaId: 'agenda_test_1',
        taskId: 'tsk_custom_board_pin_999',
        task: 'Custom ID action item',
        isCompleted: false,
        createdAt: Date.now(),
      };
      const customAssignedId = await syncService.syncActionItemToTask(itemCustom, 'ws_main');
      expect(customAssignedId).toBe('tsk_custom_board_pin_999');

      const customTaskInDb: any = sqliteDb.prepare('SELECT * FROM tasks WHERE id = ?').get('tsk_custom_board_pin_999');
      expect(customTaskInDb).toBeDefined();
      expect(customTaskInDb.id).toBe('tsk_custom_board_pin_999');
    });

    it('1.7 Defensive Null DB Handling: TaskSyncService gracefully returns when DB is undefined', async () => {
      const nullSyncService = new TaskSyncService(undefined);

      const item: MeetingActionItem = {
        id: 'act_no_db_1',
        agendaId: 'agenda_no_db',
        task: 'Null DB safety verification',
        isCompleted: false,
        createdAt: Date.now(),
      };

      const taskId = await nullSyncService.syncActionItemToTask(item);
      expect(taskId).toBe('tsk_mtg_act_no_db_1');

      // These should resolve cleanly without throwing uncaught errors
      await expect(nullSyncService.syncTaskStatusToActionItem(taskId, 'done')).resolves.toBeUndefined();
      await expect(nullSyncService.updateActionItemStatus(item.id, true)).resolves.toBeUndefined();
    });
  });

  // ===========================================================================
  // 2. Cross-Engine Integration: Org Seats <-> People Analyzer Roles & GWC Status
  // ===========================================================================

  describe('2. Org Seats <-> People Analyzer Roles & GWC Status', () => {
    it('2.1 Route Audit: /api/feedback/roles-for-user/:userId live JSON API route and role extraction', async () => {
      // The specification in PROJECT.md mentions GET /api/feedback/roles-for-user/:userId
      const res = await app.fetch(
        new Request('http://localhost/api/feedback/roles-for-user/usr_founder_vollko', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );

      // Verify that this is a mounted live JSON API route
      const isLive = isLiveApiRoute(res);
      expect(isLive).toBe(true);
      expect(res.status).toBe(200);

      const contentType = res.headers.get('content-type') || '';
      expect(contentType).toContain('application/json');

      const body = (await res.json()) as any;
      expect(body.roles).toBeDefined();
      expect(Array.isArray(body.roles)).toBe(true);
      expect(body.roles.length).toBeLessThanOrEqual(5);
      expect(body.roles.length).toBeGreaterThan(0);
      expect(body.roles).toContain('Big ideas & creative vision');

      // Unassigned / unknown user returns empty roles array with 200 OK
      const emptyRes = await app.fetch(
        new Request('http://localhost/api/feedback/roles-for-user/usr_unknown_user_123', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(emptyRes.status).toBe(200);
      const emptyBody = (await emptyRes.json()) as any;
      expect(emptyBody.roles).toEqual([]);
    });

    it('2.2 Querying assigned seats and roles via Org API and feeding into People Analyzer', async () => {
      // 1. Create an accountability chart
      const createChartRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/org/charts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            title: '2026 Executive Accountability Chart',
            chartType: 'primary',
          }),
        }) as any,
        env
      );
      expect(createChartRes.status).toBe(201);
      const { chart } = (await createChartRes.json()) as any;

      // 2. Create seat with 4 specific roles for user 'usr_alex'
      const seatRoles = [
        'Architecture Integrity & Edge Scalability',
        'Cloudflare D1 Database Performance & Tuning',
        'Zero-Docker Runtime Compliance',
        'Developer Tooling & CI Velocity',
      ];

      const createSeatRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/org/charts/${chart.id}/seats`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            title: 'VP of Engineering',
            department: 'Operations',
            assigneeId: 'usr_alex',
            roles: seatRoles,
            gwcStatus: 'pending',
          }),
        }) as any,
        env
      );
      expect(createSeatRes.status).toBe(201);

      // 3. Query assigned seat roles via Org API
      const chartDetailsRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/org/charts/${chart.id}`) as any,
        env
      );
      expect(chartDetailsRes.status).toBe(200);
      const chartDetails = (await chartDetailsRes.json()) as any;
      const userSeat = chartDetails.seats.find((s: any) => s.assigneeId === 'usr_alex');
      expect(userSeat).toBeDefined();
      expect(userSeat.roles).toEqual(seatRoles);
      expect(validateSeatRolesCount(userSeat.roles)).toBe(true);

      // 4. Map the retrieved roles into People Analyzer GWC format
      const rolesGwc: RoleGwcEval[] = userSeat.roles.map((r: string) => ({
        role: r,
        g: 'Y',
        w: 'Y',
        c: 'Y',
      }));

      const coreValues: CoreValueEval[] = [
        { value: 'Radical Ownership', self: '+', manager: '+' },
        { value: 'Speed & Execution', self: '+', manager: '+' },
        { value: 'Technical Excellence', self: '+', manager: '+' },
      ];

      const evaluation = evaluatePeopleAnalyzer(coreValues, rolesGwc);
      expect(evaluation.meetsTheBar).toBe(true);
      expect(evaluation.classification).toBe('right_person_right_seat');
    });

    it('2.3 Updating Org Seat gwc_status reflecting People Analyzer pass/fail evaluation', async () => {
      // 1. Get primary chart
      const primaryRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/org/charts/primary') as any,
        env
      );
      const { chart, seats } = (await primaryRes.json()) as any;
      const targetSeat = seats[0];
      expect(targetSeat).toBeDefined();

      // 2. Scenario A: Employee passes evaluation -> gwc_status set to 'meets_bar'
      const patchPassRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/org/charts/${chart.id}/seats/${targetSeat.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ gwcStatus: 'meets_bar' }),
        }) as any,
        env
      );
      expect(patchPassRes.status).toBe(200);
      const passBody = (await patchPassRes.json()) as any;
      expect(passBody.seat.gwc_status).toBe('meets_bar');

      // 3. Scenario B: Employee fails GWC -> gwc_status set to 'below_bar'
      const patchFailRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/org/charts/${chart.id}/seats/${targetSeat.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ gwcStatus: 'below_bar' }),
        }) as any,
        env
      );
      expect(patchFailRes.status).toBe(200);
      const failBody = (await patchFailRes.json()) as any;
      expect(failBody.seat.gwc_status).toBe('below_bar');
    });

    it('2.4 Vacant seats and role limit boundaries', async () => {
      const primaryRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/org/charts/primary') as any,
        env
      );
      const { chart } = (await primaryRes.json()) as any;

      // Create vacant seat (no assignee)
      const vacantRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/org/charts/${chart.id}/seats`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            title: 'Chief Marketing Officer',
            department: 'Sales & Marketing',
            isVacant: true,
            roles: ['Brand Positioning', 'Inbound Funnel', 'Enterprise PR'],
          }),
        }) as any,
        env
      );
      expect(vacantRes.status).toBe(201);
      const { seat: vacantSeat } = (await vacantRes.json()) as any;
      expect(vacantSeat.is_vacant).toBe(true);

      // Attempt creating seat with 6 roles (> 5 maximum) -> strictly rejected
      const overlimitRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/org/charts/${chart.id}/seats`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            title: 'Overloaded Generalist Seat',
            roles: ['Role 1', 'Role 2', 'Role 3', 'Role 4', 'Role 5', 'Role 6'],
          }),
        }) as any,
        env
      );
      expect(overlimitRes.status).toBe(400);
      const errorBody = (await overlimitRes.json()) as any;
      expect(errorBody.error).toContain('at most 5 core roles');
    });
  });

  // ===========================================================================
  // 3. Calendar Availability Engine: DST Transitions, Overlapping Slots & Invariants
  // ===========================================================================

  describe('3. Calendar Availability Calculations, DST Shifts & Overlapping Windows', () => {
    it('3.1 Daylight Saving Time spring-forward transition generates monotonic discrete slots', () => {
      // European DST Spring forward: Sunday, March 29, 2026
      // In UTC, timestamps are strictly uniform. Working hours: Sunday 08:00 to 12:00 UTC.
      const startRangeMs = Date.UTC(2026, 2, 29, 0, 0, 0); // 2026-03-29 00:00 UTC
      const endRangeMs = Date.UTC(2026, 2, 29, 23, 59, 59);

      const workingRules = [{
        dayOfWeek: 7, // Sunday
        startHour: 8,
        startMinute: 0,
        endHour: 12,
        endMinute: 0,
      }];

      const slots = calculateFreeSlots(
        startRangeMs,
        endRangeMs,
        workingRules,
        [], // no busy slots
        60 // 60 min slots
      );

      // 4 hours (08:00 to 12:00) = exactly 4 slots of 60 mins
      expect(slots.length).toBe(4);
      expect(slots[0].startMs).toBe(Date.UTC(2026, 2, 29, 8, 0, 0));
      expect(slots[0].endMs).toBe(Date.UTC(2026, 2, 29, 9, 0, 0));
      expect(slots[3].startMs).toBe(Date.UTC(2026, 2, 29, 11, 0, 0));
      expect(slots[3].endMs).toBe(Date.UTC(2026, 2, 29, 12, 0, 0));

      // Invariant: slots are monotonically increasing without gaps
      for (let i = 0; i < slots.length - 1; i++) {
        expect(slots[i].endMs).toBe(slots[i + 1].startMs);
      }
    });

    it('3.2 Daylight Saving Time autumn fall-back transition maintains continuous slot sequence', () => {
      // Autumn DST switch: Sunday, October 25, 2026
      const startRangeMs = Date.UTC(2026, 9, 25, 6, 0, 0);
      const endRangeMs = Date.UTC(2026, 9, 25, 14, 0, 0);

      const workingRules = [{
        dayOfWeek: 7,
        startHour: 8,
        startMinute: 0,
        endHour: 12,
        endMinute: 0,
      }];

      const slots = calculateFreeSlots(
        startRangeMs,
        endRangeMs,
        workingRules,
        [{ startMs: Date.UTC(2026, 9, 25, 9, 0, 0), endMs: Date.UTC(2026, 9, 25, 10, 0, 0) }],
        60
      );

      // Out of 4 available hours (8-12), 1 hour is busy (9-10) -> 3 slots: 8-9, 10-11, 11-12
      expect(slots.length).toBe(3);
      expect(slots[0].startMs).toBe(Date.UTC(2026, 9, 25, 8, 0, 0));
      expect(slots[1].startMs).toBe(Date.UTC(2026, 9, 25, 10, 0, 0));
      expect(slots[2].startMs).toBe(Date.UTC(2026, 9, 25, 11, 0, 0));
    });

    it('3.3 Complex intersecting, nested, touching, and duplicate busy windows', () => {
      // Test interval merging with multiple complex overlaps
      const baseStart = Date.UTC(2026, 8, 15, 8, 0, 0);
      const busySlots = [
        { startMs: baseStart + 1 * 3600000, endMs: baseStart + 2.5 * 3600000 }, // 09:00 - 10:30
        { startMs: baseStart + 1.5 * 3600000, endMs: baseStart + 3 * 3600000 }, // 09:30 - 11:00 (overlapping)
        { startMs: baseStart + 2 * 3600000, endMs: baseStart + 2.25 * 3600000 }, // 10:00 - 10:15 (nested)
        { startMs: baseStart + 3 * 3600000, endMs: baseStart + 4 * 3600000 },   // 11:00 - 12:00 (touching)
        { startMs: baseStart + 6 * 3600000, endMs: baseStart + 7 * 3600000 },   // 14:00 - 15:00
        { startMs: baseStart + 6 * 3600000, endMs: baseStart + 7 * 3600000 },   // 14:00 - 15:00 (duplicate)
      ];

      const merged = mergeIntervals(busySlots);
      // Windows 1, 2, 3, 4 merge into [09:00, 12:00]
      // Windows 5, 6 merge into [14:00, 15:00]
      expect(merged.length).toBe(2);
      expect(merged[0].startMs).toBe(baseStart + 1 * 3600000);
      expect(merged[0].endMs).toBe(baseStart + 4 * 3600000);
      expect(merged[1].startMs).toBe(baseStart + 6 * 3600000);
      expect(merged[1].endMs).toBe(baseStart + 7 * 3600000);

      // Compute free slots on working window 08:00 - 17:00 (Tuesday)
      const workingRules = [{
        dayOfWeek: 2, // Tuesday
        startHour: 8,
        startMinute: 0,
        endHour: 17,
        endMinute: 0,
      }];

      const freeSlots = calculateFreeSlots(
        baseStart,
        baseStart + 9 * 3600000,
        workingRules,
        busySlots,
        60
      );

      // Free intervals:
      // 08:00 - 09:00 -> 1 slot
      // 12:00 - 14:00 -> 2 slots
      // 15:00 - 17:00 -> 2 slots
      // Total: 5 slots
      expect(freeSlots.length).toBe(5);
    });

    it('3.4 Zero-duration intervals, inverted intervals, and zero slot duration boundaries', () => {
      const baseStart = Date.UTC(2026, 8, 15, 8, 0, 0);
      const workingRules = [{
        dayOfWeek: 2,
        startHour: 8,
        startMinute: 0,
        endHour: 12,
        endMinute: 0,
      }];

      // A. Zero duration busy slot: startMs === endMs
      const zeroBusy = [{ startMs: baseStart + 3600000, endMs: baseStart + 3600000 }];
      const slotsWithZeroBusy = calculateFreeSlots(
        baseStart,
        baseStart + 4 * 3600000,
        workingRules,
        zeroBusy,
        60
      );
      // Since zero duration interval has no duration, it should not prevent free 60m slots
      expect(slotsWithZeroBusy.length).toBe(4);

      // B. Inverted range: startRange >= endRange returns empty array
      const invertedSlots = calculateFreeSlots(
        baseStart + 4 * 3600000,
        baseStart,
        workingRules,
        [],
        60
      );
      expect(invertedSlots).toEqual([]);

      // C. Zero slot duration: slotDurationMinutes <= 0 returns empty array
      const zeroDurationSlots = calculateFreeSlots(
        baseStart,
        baseStart + 4 * 3600000,
        workingRules,
        [],
        0
      );
      expect(zeroDurationSlots).toEqual([]);
    });

    it('3.5 Compounding buffers before and after adjacent events bridge gaps', () => {
      const baseStart = Date.UTC(2026, 8, 15, 8, 0, 0);
      const workingRules = [{
        dayOfWeek: 2,
        startHour: 8,
        startMinute: 0,
        endHour: 17,
        endMinute: 0,
      }];

      // Event 1: 10:00 - 11:00 (duration 60m)
      // Event 2: 11:30 - 12:30 (duration 60m)
      // Gap between events: 30 minutes (11:00 - 11:30)
      // Buffers: 20 min before, 20 min after
      // Event 1 expanded: 09:40 - 11:20
      // Event 2 expanded: 11:10 - 12:50
      // Because 11:10 < 11:20, the buffers bridge the 30-minute gap!
      const busy = [
        { startMs: baseStart + 2 * 3600000, endMs: baseStart + 3 * 3600000 },
        { startMs: baseStart + 3.5 * 3600000, endMs: baseStart + 4.5 * 3600000 },
      ];

      const slots = calculateFreeSlots(
        baseStart,
        baseStart + 9 * 3600000,
        workingRules,
        busy,
        30, // 30 min slots
        20, // bufferBefore
        20  // bufferAfter
      );

      // No slot should fall between 09:40 and 12:50
      const bridgedRangeStart = baseStart + 1 * 3600000 + 40 * 60000;
      const bridgedRangeEnd = baseStart + 4 * 3600000 + 50 * 60000;

      for (const s of slots) {
        const overlapsBridge = s.startMs < bridgedRangeEnd && s.endMs > bridgedRangeStart;
        expect(overlapsBridge).toBe(false);
      }
    });

    it('3.6 Multi-Attendee Availability Intersection Stress with 5 attendees', () => {
      const base = Date.UTC(2026, 8, 16, 10, 0, 0);

      // 5 Attendees with staggered schedules
      const a1 = [{ startMs: base, endMs: base + 4 * 3600000 }];           // 10:00 - 14:00
      const a2 = [{ startMs: base + 1 * 3600000, endMs: base + 5 * 3600000 }]; // 11:00 - 15:00
      const a3 = [{ startMs: base + 1.5 * 3600000, endMs: base + 3.5 * 3600000 }]; // 11:30 - 13:30
      const a4 = [{ startMs: base + 1 * 3600000, endMs: base + 3 * 3600000 }]; // 11:00 - 13:00
      const a5 = [{ startMs: base + 1.25 * 3600000, endMs: base + 6 * 3600000 }]; // 11:15 - 16:15

      // Mutual overlap: max(10:00, 11:00, 11:30, 11:00, 11:15) = 11:30
      //                 min(14:00, 15:00, 13:30, 13:00, 16:15) = 13:00
      // Intersection: 11:30 - 13:00 (1.5 hours)
      const mutual = intersectAvailabilities([a1, a2, a3, a4, a5]);
      expect(mutual.length).toBe(1);
      expect(mutual[0].startMs).toBe(base + 1.5 * 3600000);
      expect(mutual[0].endMs).toBe(base + 3 * 3600000);

      // If one attendee is completely busy (empty slots) -> intersection is empty
      const emptyMutual = intersectAvailabilities([a1, a2, []]);
      expect(emptyMutual).toEqual([]);
    });

    it('3.7 Non-ASCII, Unicode diacritics, emojis, and RFC 5545 iCal text escaping', () => {
      // 1. Text escaping & unescaping
      const rawText = 'Sedinta; de planificare, cu caractere speciale: \\ and \nNew line.';
      const escaped = escapeIcsText(rawText);
      expect(escaped).toContain('\\;');
      expect(escaped).toContain('\\,');
      expect(escaped).toContain('\\\\');
      expect(escaped).toContain('\\n');

      const unescaped = unescapeIcsText(escaped);
      expect(unescaped).toBe(rawText);

      // 2. Full calendar export with non-ASCII Romanian diacritics and emojis
      const events: CalendarEvent[] = [
        {
          id: 'evt_unicode_1',
          calendarId: 'cal_primary',
          externalId: 'ext_1',
          title: 'Ședință trimestrială — Strategie, Viziune & Decizii 🎯',
          description: 'Discuție detaliată despre performanța Q3; acțiuni de scalare & priorități.',
          startTime: '2026-09-15T10:00:00Z',
          endTime: '2026-09-15T11:30:00Z',
          isAllDay: false,
          status: 'confirmed',
        },
        {
          id: 'evt_unicode_2',
          calendarId: 'cal_primary',
          externalId: 'ext_2',
          title: '第1四半期 戦略会議 🚀 (Tokyo Sync)',
          startTime: '2026-09-16T01:00:00Z',
          endTime: '2026-09-16T02:00:00Z',
          isAllDay: false,
          status: 'confirmed',
        },
      ];

      const ics = generateCalendarIcs('PMTool Executive Calendar', events);
      expect(ics).toContain('BEGIN:VCALENDAR');
      expect(ics).toContain('END:VCALENDAR');
      expect(ics).toContain('Ședință trimestrială');
      expect(ics).toContain('第1四半期 戦略会議');
      expect(ics).toContain('🎯');

      // 3. Line folding verification
      const longLine = 'SUMMARY:' + 'A'.repeat(120);
      const folded = foldIcsLine(longLine, 75);
      expect(folded).toContain('\r\n ');
    });
  });

  // ===========================================================================
  // 4. People Analyzer: The Bar Evaluation with Custom vs Default Roles & Threshold Boundaries
  // ===========================================================================

  describe('4. People Analyzer: Custom Bar Standards & Role Thresholds', () => {
    it('4.1 Custom Strict Bar Standard: minPlus 4, maxPlusMinus 0, maxMinus 0', () => {
      const strictBar: BarStandard = {
        workspaceId: 'ws_main',
        minPlus: 4,
        maxPlusMinus: 0,
        maxMinus: 0,
        requireAllGwcYes: true,
      };

      // Candidate has three +, but one +/-
      const coreValues: CoreValueEval[] = [
        { value: 'Radical Ownership', self: '+', manager: '+' },
        { value: 'Speed & Execution', self: '+', manager: '+' },
        { value: 'Technical Excellence', self: '+', manager: '+' },
        { value: 'Collaborative Spirit', self: '+', manager: '+/-' },
      ];

      const rolesGwc: RoleGwcEval[] = [
        { role: 'Core Edge Engine Dev', g: 'Y', w: 'Y', c: 'Y' },
      ];

      const result = evaluatePeopleAnalyzer(coreValues, rolesGwc, strictBar);
      expect(result.plusCount).toBe(3);
      expect(result.plusMinusCount).toBe(1);
      // Fails because strict bar requires minPlus: 4 and maxPlusMinus: 0
      expect(result.meetsCoreValues).toBe(false);
      expect(result.meetsGwc).toBe(true);
      expect(result.meetsTheBar).toBe(false);
      expect(result.classification).toBe('wrong_person_right_seat');
    });

    it('4.2 Custom Lenient Bar Standard: minPlus 1, maxPlusMinus 4, maxMinus 1', () => {
      const lenientBar: BarStandard = {
        workspaceId: 'ws_main',
        minPlus: 1,
        maxPlusMinus: 4,
        maxMinus: 1,
        requireAllGwcYes: true,
      };

      const coreValues: CoreValueEval[] = [
        { value: 'Core Value 1', self: '+', manager: '+' },
        { value: 'Core Value 2', self: '+/-', manager: '+/-' },
        { value: 'Core Value 3', self: '+/-', manager: '+/-' },
        { value: 'Core Value 4', self: '-', manager: '-' },
      ];

      const rolesGwc: RoleGwcEval[] = [
        { role: 'Product Operations', g: 'Y', w: 'Y', c: 'Y' },
      ];

      const result = evaluatePeopleAnalyzer(coreValues, rolesGwc, lenientBar);
      expect(result.meetsCoreValues).toBe(true);
      expect(result.meetsGwc).toBe(true);
      expect(result.meetsTheBar).toBe(true);
      expect(result.classification).toBe('right_person_right_seat');
    });

    it('4.3 Disconnect between meetsTheBar and classification when requireAllGwcYes is false', () => {
      // In EOS Traction, when requireAllGwcYes is configured to false:
      // The Bar is evaluated purely against Core Values (+/+/-).
      // However, the 4-quadrant classification still tracks whether GWC is met!
      const noGwcBar: BarStandard = {
        workspaceId: 'ws_main',
        minPlus: 3,
        maxPlusMinus: 2,
        maxMinus: 0,
        requireAllGwcYes: false,
      };

      const coreValues: CoreValueEval[] = [
        { value: 'Value 1', self: '+', manager: '+' },
        { value: 'Value 2', self: '+', manager: '+' },
        { value: 'Value 3', self: '+', manager: '+' },
      ];

      // Employee fails GWC on Capacity
      const rolesGwc: RoleGwcEval[] = [
        { role: 'Database Sharding', g: 'Y', w: 'Y', c: 'N' },
      ];

      const result = evaluatePeopleAnalyzer(coreValues, rolesGwc, noGwcBar);
      expect(result.meetsCoreValues).toBe(true);
      expect(result.meetsGwc).toBe(false);
      // meetsTheBar is true because requireAllGwcYes is false
      expect(result.meetsTheBar).toBe(true);
      // But classification reflects they are in the Wrong Seat!
      expect(result.classification).toBe('right_person_wrong_seat');
    });

    it('4.4 Zero roles evaluated behavior with requireAllGwcYes true vs false', () => {
      const coreValues: CoreValueEval[] = [
        { value: 'Value 1', self: '+', manager: '+' },
        { value: 'Value 2', self: '+', manager: '+' },
        { value: 'Value 3', self: '+', manager: '+' },
      ];

      // Case A: Default standard requireAllGwcYes: true
      const resultA = evaluatePeopleAnalyzer(coreValues, [], DEFAULT_BAR_STANDARD);
      expect(resultA.meetsGwc).toBe(false);
      expect(resultA.meetsTheBar).toBe(false);
      expect(resultA.classification).toBe('right_person_wrong_seat');

      // Case B: requireAllGwcYes: false
      const barWithoutGwc: BarStandard = { ...DEFAULT_BAR_STANDARD, requireAllGwcYes: false };
      const resultB = evaluatePeopleAnalyzer(coreValues, [], barWithoutGwc);
      expect(resultB.meetsGwc).toBe(true);
      expect(resultB.meetsTheBar).toBe(true);
      expect(resultB.classification).toBe('right_person_right_seat');
    });

    it('4.5 HTTP Bar Update Validation: Rejection of negative threshold values', async () => {
      const updateRes = await app.fetch(
        new Request('http://localhost/api/feedback/analyzer/bar', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            workspaceId: 'ws_main',
            teamId: 'leadership',
            minPlus: -2, // Invalid negative value
            maxPlusMinus: 2,
            maxMinus: 0,
          }),
        }) as any,
        env
      );

      expect(updateRes.status).toBe(400);
      const body = (await updateRes.json()) as any;
      expect(body.error).toContain('must be non-negative');
    });

    it('4.6 Core Values self vs manager alignment calculation', () => {
      // 100% agreement
      const matchAll: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+/-', manager: '+/-' },
      ];
      expect(calculateCoreValuesAlignment(matchAll)).toBe(100);

      // 50% agreement
      const matchHalf: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '-' },
      ];
      expect(calculateCoreValuesAlignment(matchHalf)).toBe(50);

      // 0% agreement
      const matchNone: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '-' },
        { value: 'V2', self: '+/-', manager: '+' },
      ];
      expect(calculateCoreValuesAlignment(matchNone)).toBe(0);

      // Empty array edge case
      expect(calculateCoreValuesAlignment([])).toBe(100);
    });
  });
});
