import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('Challenger 2 Empirical Verification: Meetings & Calendar Route Validation (Milestone 2)', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  beforeEach(() => {
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-Test',
      CALENDAR_ENCRYPTION_KEY: 'test-secret-key-calendar-encryption-32chars',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  // ===========================================================================
  // SECTION 1: MEETINGS ROUTE EMPIRICAL VERIFICATION
  // ===========================================================================
  describe('1. Meetings Route Validation & Normalization', () => {
    it('1.1.A - Meeting creation with meetingType: "level_10" succeeds and seeds 7 EOS sections', async () => {
      const payload = {
        title: 'Executive Level 10 Leadership Pulse',
        meetingType: 'level_10',
        teamId: 'leadership',
        scheduledAt: '2026-03-30T14:00:00Z',
      };

      const res = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
          body: JSON.stringify(payload),
        }),
        env
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.data).toBeDefined();
      expect(body.data.meetingType).toBe('level_10');
      expect(body.data.title).toBe('Executive Level 10 Leadership Pulse');
      expect(Array.isArray(body.data.sections)).toBe(true);
      expect(body.data.sections.length).toBe(7);

      // Verify retrieval via GET confirms persistence
      const getRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${body.data.id}`, {
          headers: {
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
        }),
        env
      );
      expect(getRes.status).toBe(200);
      const getBody = (await getRes.json()) as any;
      expect(getBody.data.meetingType).toBe('level_10');
    });

    it('1.1.B - Meeting creation with meetingType: "l10" succeeds and seeds 7 EOS sections', async () => {
      const payload = {
        title: 'Engineering L10 Weekly Pulse',
        meetingType: 'l10',
        teamId: 'engineering',
        scheduledAt: '2026-03-31T10:00:00Z',
      };

      const res = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
          body: JSON.stringify(payload),
        }),
        env
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.data).toBeDefined();
      expect(body.data.meetingType).toBe('l10');
      expect(body.data.sections.length).toBe(7);
    });

    it('1.2.A - Action item creation with empty task: "" returns HTTP 400 with "Task title is required"', async () => {
      // Create a meeting first
      const createRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
          body: JSON.stringify({ title: 'Action Item Test Meeting', meetingType: 'l10' }),
        }),
        env
      );
      const createBody = (await createRes.json()) as any;
      const meetingId = createBody.data.id;

      // Submit empty task: ''
      const res = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
          body: JSON.stringify({ task: '' }),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Task title is required');
    });

    it('1.2.B - Action item creation with whitespace-only or missing task returns HTTP 400 with "Task title is required"', async () => {
      const createRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_founder_vollko',
          },
          body: JSON.stringify({ title: 'Whitespace Task Test' }),
        }),
        env
      );
      const meetingId = ((await createRes.json()) as any).data.id;

      // Whitespace only
      const wsRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ task: '    ' }),
        }),
        env
      );
      expect(wsRes.status).toBe(400);
      expect(((await wsRes.json()) as any).error).toBe('Task title is required');

      // Missing task field entirely
      const missingRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assigneeName: 'Alice' }),
        }),
        env
      );
      expect(missingRes.status).toBe(400);
      expect(((await missingRes.json()) as any).error).toBe('Task title is required');

      // Null task field
      const nullRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ task: null }),
        }),
        env
      );
      expect(nullRes.status).toBe(400);
      expect(((await nullRes.json()) as any).error).toBe('Task title is required');
    });

    it('1.3.A - Meeting rating with rating: 15 clamps to 10', async () => {
      const createRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Rating Overflow Test' }),
        }),
        env
      );
      const meetingId = ((await createRes.json()) as any).data.id;

      const res = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rating: 15,
            attendeeName: 'Alex Mercer',
            attendeeEmail: 'alex@vollko.example',
            feedback: 'Exceeded all expectations!',
          }),
        }),
        env
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.averageRating).toBe(10);
      expect(body.data).toBeDefined();
      expect(body.data.score).toBe(10);
      expect(body.data.rating).toBe(10);
      expect(body.data.attendeeEmail).toBe('alex@vollko.example');

      // Verify persistence via GET
      const getRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}`, {
          headers: {
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
        }),
        env
      );
      const getBody = (await getRes.json()) as any;
      const persistedRating = getBody.data.ratings.find((r: any) => r.attendeeEmail === 'alex@vollko.example');
      expect(persistedRating).toBeDefined();
      expect(persistedRating.score).toBe(10);
    });

    it('1.3.B - Meeting rating with rating: -5 clamps to 1', async () => {
      const createRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Rating Underflow Test' }),
        }),
        env
      );
      const meetingId = ((await createRes.json()) as any).data.id;

      const res = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rating: -5,
            attendeeName: 'Bob Vance',
            attendeeEmail: 'bob@vollko.example',
            feedback: 'Tough meeting today.',
          }),
        }),
        env
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.averageRating).toBe(1);
      expect(body.data).toBeDefined();
      expect(body.data.score).toBe(1);
      expect(body.data.rating).toBe(1);
      expect(body.data.attendeeEmail).toBe('bob@vollko.example');

      // Verify persistence via GET
      const getRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}`, {
          headers: {
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
        }),
        env
      );
      const getBody = (await getRes.json()) as any;
      const persistedRating = getBody.data.ratings.find((r: any) => r.attendeeEmail === 'bob@vollko.example');
      expect(persistedRating).toBeDefined();
      expect(persistedRating.score).toBe(1);
    });

    it('1.3.C - Rating edge cases: string numbers ("15", "-5"), score: 99, score: -10, rating: 0', async () => {
      const createRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Rating Extreme Edge Cases' }),
        }),
        env
      );
      const meetingId = ((await createRes.json()) as any).data.id;

      // String "15" -> clamps to 10
      const resStr15 = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rating: '15', attendeeEmail: 'str15@vollko.example' }),
        }),
        env
      );
      expect(resStr15.status).toBe(200);
      expect(((await resStr15.json()) as any).data.score).toBe(10);

      // String "-5" -> clamps to 1
      const resStrNeg5 = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rating: '-5', attendeeEmail: 'strneg5@vollko.example' }),
        }),
        env
      );
      expect(resStrNeg5.status).toBe(200);
      expect(((await resStrNeg5.json()) as any).data.score).toBe(1);

      // score: 99 -> clamps to 10
      const resScore99 = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ score: 99, attendeeEmail: 'score99@vollko.example' }),
        }),
        env
      );
      expect(resScore99.status).toBe(200);
      expect(((await resScore99.json()) as any).data.score).toBe(10);

      // score: -10 -> clamps to 1
      const resScoreNeg10 = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ score: -10, attendeeEmail: 'scoreneg10@vollko.example' }),
        }),
        env
      );
      expect(resScoreNeg10.status).toBe(200);
      expect(((await resScoreNeg10.json()) as any).data.score).toBe(1);

      // rating: 0 -> Due to (Number(rawScore) || 8), falsy 0 falls back to default 8 instead of clamping to 1
      const resRating0 = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rating: 0, attendeeEmail: 'rating0@vollko.example' }),
        }),
        env
      );
      expect(resRating0.status).toBe(200);
      expect(((await resRating0.json()) as any).data.score).toBe(8);
    });
  });

  // ===========================================================================
  // SECTION 2: CALENDAR ROUTE EMPIRICAL VERIFICATION
  // ===========================================================================
  describe('2. Calendar Route Validation', () => {
    it('2.1.A - Event creation with invalid startTime: "not-a-date" returns HTTP 400 with "startTime and endTime must be valid ISO 8601 date strings"', async () => {
      const payload = {
        title: 'Sprint Planning',
        startTime: 'not-a-date',
        endTime: '2026-03-24T10:00:00Z',
        calendarId: 'mock-primary-cal',
      };

      const res = await app.fetch(
        new Request('http://localhost/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('startTime and endTime must be valid ISO 8601 date strings');
    });

    it('2.1.B - Event creation with invalid endTime: "invalid-iso" returns HTTP 400 with "startTime and endTime must be valid ISO 8601 date strings"', async () => {
      const payload = {
        title: 'Sprint Retrospective',
        startTime: '2026-03-24T09:00:00Z',
        endTime: 'invalid-iso',
        calendarId: 'mock-primary-cal',
      };

      const res = await app.fetch(
        new Request('http://localhost/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('startTime and endTime must be valid ISO 8601 date strings');
    });

    it('2.2.A - Event creation with missing title returns HTTP 400', async () => {
      const payload = {
        startTime: '2026-03-24T09:00:00Z',
        endTime: '2026-03-24T10:00:00Z',
        calendarId: 'mock-primary-cal',
      };

      const res = await app.fetch(
        new Request('http://localhost/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('title, startTime, and endTime are required');
    });

    it('2.2.B - Event creation with empty title: "" returns HTTP 400', async () => {
      const payload = {
        title: '',
        startTime: '2026-03-24T09:00:00Z',
        endTime: '2026-03-24T10:00:00Z',
        calendarId: 'mock-primary-cal',
      };

      const res = await app.fetch(
        new Request('http://localhost/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('title, startTime, and endTime are required');
    });

    it('2.2.C - Event creation with missing calendarId returns HTTP 400', async () => {
      const payload = {
        title: 'Quarterly Review',
        startTime: '2026-03-24T09:00:00Z',
        endTime: '2026-03-24T10:00:00Z',
      };

      const res = await app.fetch(
        new Request('http://localhost/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('calendarId is required');
    });

    it('2.3.A - ICS import with missing icsContent returns HTTP 400 with "calendarId and icsContent are required"', async () => {
      const res = await app.fetch(
        new Request('http://localhost/api/calendar/import/ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ calendarId: 'mock-primary-cal' }),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('calendarId and icsContent are required');
    });

    it('2.3.B - ICS import with missing calendarId returns HTTP 400 with "calendarId and icsContent are required"', async () => {
      const res = await app.fetch(
        new Request('http://localhost/api/calendar/import/ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR' }),
        }),
        env
      );

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('calendarId and icsContent are required');
    });

    it('2.3.C - ICS import with empty object {} or empty strings returns HTTP 400 with "calendarId and icsContent are required"', async () => {
      // Empty object
      const resEmpty = await app.fetch(
        new Request('http://localhost/api/calendar/import/ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
        env
      );
      expect(resEmpty.status).toBe(400);
      expect(((await resEmpty.json()) as any).error).toBe('calendarId and icsContent are required');

      // Empty string fields
      const resEmptyStrings = await app.fetch(
        new Request('http://localhost/api/calendar/import/ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ calendarId: '', icsContent: '' }),
        }),
        env
      );
      expect(resEmptyStrings.status).toBe(400);
      expect(((await resEmptyStrings.json()) as any).error).toBe('calendarId and icsContent are required');
    });

    it('2.3.D - ICS import with valid calendarId and icsContent succeeds with HTTP 200', async () => {
      const validIcs = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//PMTool//Test//EN',
        'BEGIN:VEVENT',
        'UID:evt_import_test_1',
        'DTSTAMP:20260324T080000Z',
        'DTSTART:20260324T090000Z',
        'DTEND:20260324T100000Z',
        'SUMMARY:Empirically Imported Sync Event',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');

      const res = await app.fetch(
        new Request('http://localhost/api/calendar/import/ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            calendarId: 'mock-primary-cal',
            icsContent: validIcs,
          }),
        }),
        env
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.count).toBe(1);
      expect(Array.isArray(body.events)).toBe(true);
      expect(body.events[0].title).toBe('Empirically Imported Sync Event');
    });

    it('2.4 - Malformed JSON body handling returns HTTP 400 across meetings and calendar routes', async () => {
      // Meetings create
      const badMeetingsRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{ unclosed json',
        }),
        env
      );
      expect(badMeetingsRes.status).toBe(400);
      expect(((await badMeetingsRes.json()) as any).error).toBe('Invalid JSON request body');

      // Calendar events create
      const badCalEventsRes = await app.fetch(
        new Request('http://localhost/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{ invalid: syntax',
        }),
        env
      );
      expect(badCalEventsRes.status).toBe(400);
      expect(((await badCalEventsRes.json()) as any).error).toBe('Invalid JSON request body');

      // Calendar ICS import
      const badIcsRes = await app.fetch(
        new Request('http://localhost/api/calendar/import/ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: 'Not even JSON',
        }),
        env
      );
      expect(badIcsRes.status).toBe(400);
      expect(((await badIcsRes.json()) as any).error).toBe('Invalid JSON request body');
    });
  });
});
