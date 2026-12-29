import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  parseIcsDate,
  parseIcs,
  formatIcsDate,
  foldIcsLine,
  splitQuoteSafe,
  generateIcs,
  generateCalendarIcs,
  IcalCalendarProvider,
} from '../src/modules/calendar/providers/ical';
import { MicrosoftGraphProvider } from '../src/modules/calendar/providers/microsoft';
import { Hono } from 'hono';
import { calendarRouter } from '../src/modules/calendar/router/calendar-router';
import type { Env } from '../src/types';

describe('Milestone 2 Iteration 2 Challenger Verification & Stress Harness', () => {
  // =========================================================================
  // 1. iCal RFC 5545 & TZID Parsing Stress Testing
  // =========================================================================
  describe('1. iCal RFC 5545 & TZID Parsing Stress Testing', () => {
    it('parses raw TZID parameter variations without defaulting to current time', () => {
      const inputs = [
        ';TZID=America/New_York:20260401T093000',
        ';TZID="America/New_York":20260401T093000',
        ';TZID=Europe/Bucharest:20261231T235959',
        ';TZID=UTC:20260101T000000Z',
        ';TZID=/freeassociation.sourceforge.net/TzId/America/New_York:20260704T120000',
      ];

      for (const input of inputs) {
        const parsed = parseIcsDate(input);
        expect(parsed.isAllDay).toBe(false);
        // Ensure it did NOT fall back to Date.now()
        const parsedYear = new Date(parsed.iso).getUTCFullYear();
        expect(parsedYear).toBe(2026);
      }
    });

    it('parses full VEVENT strings with various TZID representations', () => {
      const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Test//EN',
        'BEGIN:VEVENT',
        'UID:tzid-stress-1',
        'DTSTAMP:20260913T100000Z',
        'DTSTART;TZID=America/New_York:20260515T143000',
        'DTEND;TZID=America/New_York:20260515T153000',
        'SUMMARY:Product Strategy in NY',
        'END:VEVENT',
        'BEGIN:VEVENT',
        'UID:tzid-stress-2',
        'DTSTAMP:20260913T100000Z',
        'DTSTART;TZID="Europe/London":20260601T090000',
        'DTEND;TZID="Europe/London":20260601T100000',
        'SUMMARY:London Sync',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');

      const events = parseIcs(ics);
      expect(events).toHaveLength(2);

      expect(events[0].startTime).toBe('2026-05-15T14:30:00.000Z');
      expect(events[0].endTime).toBe('2026-05-15T15:30:00.000Z');
      expect(events[0].title).toBe('Product Strategy in NY');

      expect(events[1].startTime).toBe('2026-06-01T09:00:00.000Z');
      expect(events[1].endTime).toBe('2026-06-01T10:00:00.000Z');
      expect(events[1].title).toBe('London Sync');
    });

    it('preserves start and end times without DTEND by applying standard RFC durations', () => {
      // 1. Timed event without DTEND defaults to +1 hour
      const timedIcs = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        'UID:timed-no-dtend',
        'DTSTAMP:20260913T100000Z',
        'DTSTART:20260710T100000Z',
        'SUMMARY:1-Hour Implicit Meeting',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');

      const timedEvents = parseIcs(timedIcs);
      expect(timedEvents).toHaveLength(1);
      expect(timedEvents[0].startTime).toBe('2026-07-10T10:00:00.000Z');
      expect(timedEvents[0].endTime).toBe('2026-07-10T11:00:00.000Z');

      // 2. All-day event without DTEND defaults to +1 day
      const allDayIcs = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        'UID:allday-no-dtend',
        'DTSTAMP:20260913T100000Z',
        'DTSTART;VALUE=DATE:20261225',
        'SUMMARY:Christmas All Day',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');

      const allDayEvents = parseIcs(allDayIcs);
      expect(allDayEvents).toHaveLength(1);
      expect(allDayEvents[0].isAllDay).toBe(true);
      expect(allDayEvents[0].startTime).toBe('2026-12-25T00:00:00.000Z');
      expect(allDayEvents[0].endTime).toBe('2026-12-26T00:00:00.000Z');

      // 3. Event with explicit DURATION (e.g. PT45M)
      const durationIcs = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        'UID:duration-event',
        'DTSTAMP:20260913T100000Z',
        'DTSTART:20260820T140000Z',
        'DURATION:PT45M',
        'SUMMARY:45-Minute Standup',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');

      const durationEvents = parseIcs(durationIcs);
      expect(durationEvents).toHaveLength(1);
      expect(durationEvents[0].startTime).toBe('2026-08-20T14:00:00.000Z');
      expect(durationEvents[0].endTime).toBe('2026-08-20T14:45:00.000Z');
    });

    it('folds lines properly with foldIcsLine at 75 octet boundary and round-trips via parseIcs', () => {
      const longSummary = 'A'.repeat(120);
      const event = {
        id: 'evt_fold_test',
        calendarId: 'cal_fold',
        externalId: 'ext_fold_test',
        title: longSummary,
        startTime: '2026-09-13T10:00:00.000Z',
        endTime: '2026-09-13T11:00:00.000Z',
        isAllDay: false,
        status: 'confirmed' as const,
      };

      const ics = generateIcs(event);
      const lines = ics.split('\r\n');
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(75);
      }

      // Roundtrip test through parseIcs
      const parsed = parseIcs(ics);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].title).toBe(longSummary);
    });

    it('correctly splits quotes and semicolons in attendee parameters', () => {
      const raw = 'ATTENDEE;CN="Lastname, Firstname; Jr.";ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED:mailto:user@example.com';
      const parts = splitQuoteSafe(raw, ';');
      expect(parts).toHaveLength(4);
      expect(parts[0]).toBe('ATTENDEE');
      expect(parts[1]).toBe('CN="Lastname, Firstname; Jr."');
      expect(parts[2]).toBe('ROLE=REQ-PARTICIPANT');
      expect(parts[3]).toBe('PARTSTAT=ACCEPTED:mailto:user@example.com');
    });
  });

  // =========================================================================
  // 2. Microsoft Graph Delta Sync & 410 Gone Recovery
  // =========================================================================
  describe('2. Microsoft Graph Delta Sync & 410 Gone Recovery', () => {
    const provider = new MicrosoftGraphProvider({
      clientId: 'ms-client-test',
      clientSecret: 'ms-secret-test',
    });

    const originalFetch = global.fetch;
    afterEach(() => {
      global.fetch = originalFetch;
    });

    it('routes raw delta token by appending $deltatoken query param to calendarView/delta', async () => {
      let calledUrl = '';
      global.fetch = vi.fn(async (url: any) => {
        calledUrl = url.toString();
        return new Response(
          JSON.stringify({
            value: [
              {
                id: 'evt_ms_1',
                subject: 'Delta Synced Event',
                start: { dateTime: '2026-09-13T12:00:00', timeZone: 'UTC' },
                end: { dateTime: '2026-09-13T13:00:00', timeZone: 'UTC' },
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=next_token_456',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const res = await provider.listEvents('fake_token', 'primary_cal', {
        syncToken: 'raw_delta_token_123',
      });

      expect(calledUrl).toContain('/me/calendars/primary_cal/calendarView/delta?$deltatoken=raw_delta_token_123');
      expect(res.events).toHaveLength(1);
      expect(res.events[0].title).toBe('Delta Synced Event');
      expect(res.nextSyncToken).toBe('https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=next_token_456');
    });

    it('routes full http deltaLink URL directly when options.syncToken starts with http', async () => {
      let calledUrl = '';
      global.fetch = vi.fn(async (url: any) => {
        calledUrl = url.toString();
        return new Response(
          JSON.stringify({
            value: [],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=newer_token_789',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const fullDeltaUrl = 'https://graph.microsoft.com/v1.0/me/calendars/primary_cal/calendarView/delta?$deltatoken=existing_delta';
      const res = await provider.listEvents('fake_token', 'primary_cal', {
        syncToken: fullDeltaUrl,
      });

      expect(calledUrl).toBe(fullDeltaUrl);
      expect(res.nextSyncToken).toBe('https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=newer_token_789');
    });

    it('handles 410 Gone by restarting fresh full query when expired deltaToken is encountered', async () => {
      let fetchCount = 0;
      const urls: string[] = [];

      global.fetch = vi.fn(async (url: any) => {
        fetchCount++;
        const u = url.toString();
        urls.push(u);

        if (fetchCount === 1) {
          // Return 410 Gone on expired delta query
          return new Response(
            JSON.stringify({
              error: { code: 'resyncRequired', message: 'Sync state is invalidated.' },
            }),
            { status: 410, statusText: 'Gone', headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Return fresh sync results
        return new Response(
          JSON.stringify({
            value: [
              {
                id: 'evt_fresh_1',
                subject: 'Fresh Event After 410 Recovery',
                start: { dateTime: '2026-09-13T15:00:00Z', timeZone: 'UTC' },
                end: { dateTime: '2026-09-13T16:00:00Z', timeZone: 'UTC' },
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=fresh_token_999',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const res = await provider.listEvents('fake_token', 'cal_123', {
        syncToken: 'expired_token',
      });

      expect(fetchCount).toBe(2);
      expect(urls[0]).toContain('$deltatoken=expired_token');
      expect(urls[1]).toContain('/events?$top=100');
      expect(res.events).toHaveLength(1);
      expect(res.events[0].title).toBe('Fresh Event After 410 Recovery');
      expect(res.nextSyncToken).toBe('https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=fresh_token_999');
    });
  });

  // =========================================================================
  // 3. Calendar Router HTTP Status Code Semantics
  // =========================================================================
  describe('3. Calendar Router HTTP Status Code Semantics', () => {
    const app = new Hono<{ Bindings: Env }>();
    app.route('/api/calendar', calendarRouter);

    const env: Env = {
      CALENDAR_ENCRYPTION_KEY: 'test-secret-key-at-least-32-chars-long!',
    } as any;

    it('returns 404 on non-existent connection DELETE', async () => {
      const res = await app.request('/api/calendar/connections/conn_missing_999', {
        method: 'DELETE',
      }, env);

      expect(res.status).toBe(404);
      const body = await res.json<any>();
      expect(body.error).toContain('Connection conn_missing_999 not found');
    });

    it('returns 404 on non-existent calendar sync POST', async () => {
      const res = await app.request('/api/calendar/calendars/cal_missing_999/sync', {
        method: 'POST',
      }, env);

      expect(res.status).toBe(404);
      const body = await res.json<any>();
      expect(body.error).toContain('Calendar cal_missing_999 not found');
    });

    it('returns 400 on malformed or non-ISO dates in POST /api/calendar/events', async () => {
      const invalidDates = [
        { startTime: 'invalid-date', endTime: '2026-09-13T10:00:00Z' },
        { startTime: '2026-09-13T10:00:00Z', endTime: 'not-a-valid-timestamp' },
        { startTime: 'random gibberish', endTime: 'another invalid date' },
      ];

      for (const dates of invalidDates) {
        const res = await app.request('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            calendarId: 'mock-primary-cal',
            title: 'Test Event',
            ...dates,
          }),
        }, env);

        expect(res.status).toBe(400);
        const body = await res.json<any>();
        expect(body.error).toContain('ISO 8601');
      }
    });

    it('returns 404 on non-existent event PATCH and DELETE', async () => {
      const patchRes = await app.request('/api/calendar/events/evt_non_existent_123', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Updated' }),
      }, env);

      expect(patchRes.status).toBe(404);
      const patchBody = await patchRes.json<any>();
      expect(patchBody.error).toContain('Event evt_non_existent_123 not found');

      const deleteRes = await app.request('/api/calendar/events/evt_non_existent_123', {
        method: 'DELETE',
      }, env);

      expect(deleteRes.status).toBe(404);
      const deleteBody = await deleteRes.json<any>();
      expect(deleteBody.error).toContain('Event evt_non_existent_123 not found');
    });

    it('returns 404 on non-existent meeting agenda GET', async () => {
      const res = await app.request('/api/calendar/meetings/agendas/agenda_non_existent_456', {
        method: 'GET',
      }, env);

      expect(res.status).toBe(404);
      const body = await res.json<any>();
      expect(body.error).toContain('Agenda not found');
    });
  });
});
